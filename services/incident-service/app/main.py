import asyncio
import json
import logging
import uuid

import aio_pika
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.messaging.connection import close_connection, get_channel, get_connection
from app.repositories.incident_repository import IncidentRepository
from app.routers import incidents
from app.routers import photos
from app.services.incident_service import IncidentService

logging.basicConfig(level=settings.LOG_LEVEL)
logger = logging.getLogger(__name__)

EXCHANGE_NAME = "smartcity.events"

app = FastAPI(
    title="Incident Service",
    description="Manages incident lifecycle for the Smart City platform.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Event consumer handlers
# ---------------------------------------------------------------------------


async def handle_dispatch_assigned(message: aio_pika.IncomingMessage) -> None:
    """
    dispatch.assigned → transition incident SCORED → DISPATCHED.
    Records assigned_technician_id.
    """
    async with message.process(requeue=False):
        try:
            envelope = json.loads(message.body)
            payload = envelope.get("payload", {})
            incident_id_str = payload.get("incident_id")
            technician_id_str = payload.get("technician_id")

            if not incident_id_str:
                logger.warning("dispatch.assigned missing incident_id; skipping")
                return

            incident_id = uuid.UUID(incident_id_str)
            technician_id = uuid.UUID(technician_id_str) if technician_id_str else None

            async with AsyncSessionLocal() as session:
                async with session.begin():
                    service = IncidentService(IncidentRepository(session))
                    await service.transition_status(
                        incident_id, "DISPATCHED", technician_id=technician_id
                    )
            logger.info("dispatch.assigned: incident %s → DISPATCHED", incident_id)
        except Exception as exc:
            logger.error("Error handling dispatch.assigned: %s", exc, exc_info=True)


async def handle_dispatch_accepted(message: aio_pika.IncomingMessage) -> None:
    """
    dispatch.accepted → transition incident DISPATCHED → ACCEPTED.
    """
    async with message.process(requeue=False):
        try:
            envelope = json.loads(message.body)
            payload = envelope.get("payload", {})
            incident_id_str = payload.get("incident_id")

            if not incident_id_str:
                logger.warning("dispatch.accepted missing incident_id; skipping")
                return

            incident_id = uuid.UUID(incident_id_str)

            async with AsyncSessionLocal() as session:
                async with session.begin():
                    service = IncidentService(IncidentRepository(session))
                    await service.transition_status(incident_id, "ACCEPTED")
            logger.info("dispatch.accepted: incident %s → ACCEPTED", incident_id)
        except Exception as exc:
            logger.error("Error handling dispatch.accepted: %s", exc, exc_info=True)


async def handle_dispatch_completed(message: aio_pika.IncomingMessage) -> None:
    """
    dispatch.completed → transition incident ACCEPTED → RESOLVED.
    """
    async with message.process(requeue=False):
        try:
            envelope = json.loads(message.body)
            payload = envelope.get("payload", {})
            incident_id_str = payload.get("incident_id")

            if not incident_id_str:
                logger.warning("dispatch.completed missing incident_id; skipping")
                return

            incident_id = uuid.UUID(incident_id_str)

            async with AsyncSessionLocal() as session:
                async with session.begin():
                    service = IncidentService(IncidentRepository(session))
                    await service.transition_status(incident_id, "RESOLVED")
            logger.info("dispatch.completed: incident %s → RESOLVED", incident_id)
        except Exception as exc:
            logger.error("Error handling dispatch.completed: %s", exc, exc_info=True)


async def _start_consumers() -> None:
    """Declare queues and start consuming dispatch events."""
    try:
        channel = await get_channel()
        exchange = await channel.declare_exchange(
            EXCHANGE_NAME,
            aio_pika.ExchangeType.TOPIC,
            durable=True,
        )

        # Queue for dispatch.assigned
        q_assigned = await channel.declare_queue(
            "incident-service.dispatch.assigned",
            durable=True,
        )
        await q_assigned.bind(exchange, routing_key="dispatch.assigned")
        await q_assigned.consume(handle_dispatch_assigned)
        logger.info("Listening on dispatch.assigned")

        # Queue for dispatch.accepted
        q_accepted = await channel.declare_queue(
            "incident-service.dispatch.accepted",
            durable=True,
        )
        await q_accepted.bind(exchange, routing_key="dispatch.accepted")
        await q_accepted.consume(handle_dispatch_accepted)
        logger.info("Listening on dispatch.accepted")

        # Queue for dispatch.completed
        q_completed = await channel.declare_queue(
            "incident-service.dispatch.completed",
            durable=True,
        )
        await q_completed.bind(exchange, routing_key="dispatch.completed")
        await q_completed.consume(handle_dispatch_completed)
        logger.info("Listening on dispatch.completed")

    except Exception as exc:
        logger.warning("Could not start RabbitMQ consumers: %s", exc)


# ---------------------------------------------------------------------------
# App lifecycle
# ---------------------------------------------------------------------------


@app.on_event("startup")
async def startup() -> None:
    logger.info("Starting %s...", settings.SERVICE_NAME)
    try:
        await get_connection()
        await _start_consumers()
    except Exception as exc:
        logger.warning("RabbitMQ not available at startup: %s", exc)


@app.on_event("shutdown")
async def shutdown() -> None:
    await close_connection()


app.include_router(incidents.router)
app.include_router(photos.router)


@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "service": settings.SERVICE_NAME}
