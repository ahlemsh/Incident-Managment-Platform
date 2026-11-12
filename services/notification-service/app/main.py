import logging
import uuid
from datetime import datetime, timezone

import httpx
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.messaging.connection import close_connection, get_connection
from app.messaging.consumer import start_consumer
from app.models.notification import Notification
from app.repositories.notification_repository import NotificationRepository
from app.routers import notifications

logging.basicConfig(level=settings.LOG_LEVEL)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Notification Service",
    description="Manages and dispatches notifications for the Smart City platform.",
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
# Helper
# ---------------------------------------------------------------------------

async def _save_notification(
    user_id: uuid.UUID,
    notification_type: str,
    title: str,
    message: str,
    incident_id: uuid.UUID | None = None,
    channel: str = "in_app",
    status: str = "sent",
) -> None:
    """Persist a notification row in the DB."""
    async with AsyncSessionLocal() as session:
        repo = NotificationRepository(session)
        notif = Notification(
            user_id=user_id,
            incident_id=incident_id,
            type=notification_type,
            title=title,
            message=message,
            channel=channel,
            status=status,
            sent_at=datetime.now(timezone.utc) if status == "sent" else None,
        )
        await repo.create(notif)
        await session.commit()
        logger.info(
            "Notification saved: type=%s user_id=%s incident_id=%s",
            notification_type, user_id, incident_id,
        )


async def _fetch_citizen_id(incident_id: str) -> uuid.UUID | None:
    """Try to retrieve citizen_id from incident-service. Returns None on any error."""
    url = f"http://smartcity-incident-service:8002/api/v1/incidents/{incident_id}"
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(url)
            if resp.status_code == 200:
                data = resp.json()
                cid = data.get("citizen_id")
                return uuid.UUID(cid) if cid else None
    except Exception as exc:
        logger.warning("Could not fetch citizen_id for incident %s: %s", incident_id, exc)
    return None


# ---------------------------------------------------------------------------
# Event handlers
# ---------------------------------------------------------------------------

async def handle_incident_created(payload: dict) -> None:
    """incident.created → notify the citizen that their report was received."""
    incident_id_str = payload.get("incident_id")
    citizen_id_str = payload.get("citizen_id")

    if not citizen_id_str:
        logger.warning("incident.created payload missing citizen_id: %s", payload)
        return

    try:
        citizen_id = uuid.UUID(citizen_id_str)
        incident_id = uuid.UUID(incident_id_str) if incident_id_str else None
    except (ValueError, TypeError) as exc:
        logger.error("Invalid UUID in incident.created payload: %s", exc)
        return

    await _save_notification(
        user_id=citizen_id,
        notification_type="incident_received",
        title="Incident signalé",
        message="Votre incident a été enregistré et est en cours de traitement.",
        incident_id=incident_id,
        channel="in_app",
        status="sent",
    )


async def handle_dispatch_assigned(payload: dict) -> None:
    """dispatch.assigned → notify the citizen that a technician was assigned."""
    incident_id_str = payload.get("incident_id")
    citizen_id_str = payload.get("citizen_id")
    assignment_id_str = payload.get("assignment_id")

    if not citizen_id_str:
        logger.warning("dispatch.assigned payload missing citizen_id: %s", payload)
        return

    try:
        citizen_id = uuid.UUID(citizen_id_str)
        incident_id = uuid.UUID(incident_id_str) if incident_id_str else None
    except (ValueError, TypeError) as exc:
        logger.error("Invalid UUID in dispatch.assigned payload: %s", exc)
        return

    await _save_notification(
        user_id=citizen_id,
        notification_type="incident_assigned",
        title="Incident pris en charge",
        message="Un technicien a été assigné à votre incident.",
        incident_id=incident_id,
        channel="in_app",
        status="sent",
    )

    technician_id_str = payload.get("technician_id")
    if technician_id_str:
        try:
            technician_id = uuid.UUID(technician_id_str)
        except (ValueError, TypeError) as exc:
            logger.error("Invalid technician_id UUID in dispatch.assigned payload: %s", exc)
            return
        await _save_notification(
            user_id=technician_id,
            notification_type="new_assignment",
            title="Nouvelle assignation",
            message=f"Vous avez été assigné à l'incident #{incident_id}",
            incident_id=incident_id,
            channel="in_app",
            status="sent",
        )


async def handle_dispatch_accepted(payload: dict) -> None:
    """dispatch.accepted → notify the citizen that the technician is on their way."""
    incident_id_str = payload.get("incident_id")
    citizen_id_str = payload.get("citizen_id")

    if not citizen_id_str:
        logger.warning("dispatch.accepted payload missing citizen_id: %s", payload)
        return

    try:
        citizen_id = uuid.UUID(citizen_id_str)
        incident_id = uuid.UUID(incident_id_str) if incident_id_str else None
    except (ValueError, TypeError) as exc:
        logger.error("Invalid UUID in dispatch.accepted payload: %s", exc)
        return

    await _save_notification(
        user_id=citizen_id,
        notification_type="technician_accepted",
        title="Technicien en route",
        message="Le technicien est en route pour traiter votre incident.",
        incident_id=incident_id,
        channel="in_app",
        status="sent",
    )


async def handle_incident_status_changed(payload: dict) -> None:
    """incident.status_changed → notify citizen when incident is RESOLVED."""
    new_status = payload.get("new_status")
    if new_status != "RESOLVED":
        return  # only act on RESOLVED transitions

    incident_id_str = payload.get("incident_id")
    citizen_id_str = payload.get("citizen_id")

    # citizen_id may be absent from the payload — try to fetch it
    if not citizen_id_str and incident_id_str:
        citizen_id = await _fetch_citizen_id(incident_id_str)
        if not citizen_id:
            logger.warning(
                "incident.status_changed: could not determine citizen_id for incident %s — skipping",
                incident_id_str,
            )
            return
    elif citizen_id_str:
        try:
            citizen_id = uuid.UUID(citizen_id_str)
        except (ValueError, TypeError) as exc:
            logger.error("Invalid citizen_id UUID in incident.status_changed: %s", exc)
            return
    else:
        logger.warning("incident.status_changed payload missing both citizen_id and incident_id")
        return

    try:
        incident_id = uuid.UUID(incident_id_str) if incident_id_str else None
    except (ValueError, TypeError):
        incident_id = None

    await _save_notification(
        user_id=citizen_id,
        notification_type="incident_resolved",
        title="Incident résolu",
        message="Votre incident a été résolu. Merci pour votre signalement.",
        incident_id=incident_id,
        channel="in_app",
        status="sent",
    )


# ---------------------------------------------------------------------------
# Startup / shutdown
# ---------------------------------------------------------------------------

@app.on_event("startup")
async def startup() -> None:
    logger.info("Starting %s...", settings.SERVICE_NAME)
    try:
        await get_connection()

        await start_consumer(
            queue_name="notifications.incident_created",
            handler=handle_incident_created,
            routing_key="incident.created",
        )
        await start_consumer(
            queue_name="notifications.dispatch_assigned",
            handler=handle_dispatch_assigned,
            routing_key="dispatch.assigned",
        )
        await start_consumer(
            queue_name="notifications.dispatch_accepted",
            handler=handle_dispatch_accepted,
            routing_key="dispatch.accepted",
        )
        await start_consumer(
            queue_name="notifications.incident_status_changed",
            handler=handle_incident_status_changed,
            routing_key="incident.status_changed",
        )

        logger.info("RabbitMQ consumers started (4 queues registered).")
    except Exception as exc:
        logger.warning("RabbitMQ not available at startup: %s", exc)


@app.on_event("shutdown")
async def shutdown() -> None:
    await close_connection()


app.include_router(notifications.router)


@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "service": settings.SERVICE_NAME}
