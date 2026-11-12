"""
Dispatch Service (port 8005)

Responsibilities:
  - Manage technician-to-incident assignments (CRUD)
  - Auto-assign on incident.created event
  - React to incident.status_changed (cancel on terminal states)
  - Publish dispatch.assigned and dispatch.accepted events
  - 30-minute escalation timer if assignment not accepted
"""
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.messaging.connection import close_connection, get_connection
from app.messaging.consumer import start_consumer
from app.routers import assignments

logging.basicConfig(level=settings.LOG_LEVEL)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Dispatch Service",
    description="Manages technician dispatch, auto-assignment and escalation.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup() -> None:
    logger.info("Starting %s...", settings.SERVICE_NAME)
    try:
        await get_connection()
        # Start RabbitMQ consumers
        await _start_consumers()
        logger.info("RabbitMQ consumers started.")
    except Exception as exc:
        logger.warning("RabbitMQ not available at startup: %s", exc)


async def _start_consumers() -> None:
    """Register all RabbitMQ event consumers."""
    from app.services.dispatch_service import (
        handle_incident_created,
        handle_incident_status_changed,
    )

    # Consume incident.created to trigger auto-assign
    # Queue name is service-scoped; routing key is the event published by incident-service
    await start_consumer(
        "dispatch.incident.created",
        handle_incident_created,
        routing_key="incident.created",
    )

    # Consume incident.status_changed to cancel pending assignments on terminal states
    await start_consumer(
        "dispatch.incident.status_changed",
        handle_incident_status_changed,
        routing_key="incident.status_changed",
    )


@app.on_event("shutdown")
async def shutdown() -> None:
    await close_connection()
    logger.info("%s stopped.", settings.SERVICE_NAME)


app.include_router(assignments.router)


@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "service": settings.SERVICE_NAME}
