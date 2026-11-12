"""
Dispatch service event publishers.
Routing keys: dispatch.assigned, dispatch.accepted
Exchange: smartcity.events (TOPIC, durable)
"""
import uuid
import logging

from app.messaging.publisher import publish_event

logger = logging.getLogger(__name__)


async def publish_dispatch_assigned(
    incident_id: uuid.UUID,
    technician_id: uuid.UUID,
    assignment_id: uuid.UUID,
    citizen_id: uuid.UUID | None,
) -> None:
    """Publish dispatch.assigned event so Incidents transitions to DISPATCHED."""
    payload = {
        "incident_id": str(incident_id),
        "technician_id": str(technician_id),
        "assignment_id": str(assignment_id),
        "citizen_id": str(citizen_id) if citizen_id else None,
    }
    try:
        await publish_event("dispatch.assigned", payload)
        logger.info(
            "Published dispatch.assigned for incident=%s technician=%s",
            incident_id,
            technician_id,
        )
    except Exception as exc:
        logger.error("Failed to publish dispatch.assigned: %s", exc)


async def publish_dispatch_accepted(
    incident_id: uuid.UUID,
    technician_id: uuid.UUID,
    assignment_id: uuid.UUID,
    citizen_id: uuid.UUID | None,
) -> None:
    """Publish dispatch.accepted event so Incidents transitions to ACCEPTED."""
    payload = {
        "incident_id": str(incident_id),
        "technician_id": str(technician_id),
        "assignment_id": str(assignment_id),
        "citizen_id": str(citizen_id) if citizen_id else None,
    }
    try:
        await publish_event("dispatch.accepted", payload)
        logger.info(
            "Published dispatch.accepted for incident=%s technician=%s",
            incident_id,
            technician_id,
        )
    except Exception as exc:
        logger.error("Failed to publish dispatch.accepted: %s", exc)


async def publish_dispatch_completed(
    incident_id: uuid.UUID,
    technician_id: uuid.UUID,
    assignment_id: uuid.UUID,
    citizen_id: uuid.UUID | None,
) -> None:
    """Publish dispatch.completed event so Incidents transitions to RESOLVED."""
    payload = {
        "incident_id": str(incident_id),
        "technician_id": str(technician_id),
        "assignment_id": str(assignment_id),
        "citizen_id": str(citizen_id) if citizen_id else None,
    }
    try:
        await publish_event("dispatch.completed", payload)
        logger.info(
            "Published dispatch.completed for incident=%s technician=%s",
            incident_id,
            technician_id,
        )
    except Exception as exc:
        logger.error("Failed to publish dispatch.completed: %s", exc)
