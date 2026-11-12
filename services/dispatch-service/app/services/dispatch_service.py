"""
Dispatch service — auto-assignment, escalation, and acceptance logic.

Flow:
  incident.created (event) → handle_incident_created → create assignment → dispatch.assigned
  PATCH /assignments/{id} status=accepted → dispatch.accepted + mark technician busy
  PATCH /assignments/{id} status=completed → mark technician available
  Escalation timer (30 min) → escalate_assignment
"""
import asyncio
import logging
import math
import uuid
from datetime import datetime, timezone
from typing import Optional

import httpx

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.models.assignment import Assignment
from app.repositories.assignment_repository import AssignmentRepository
from app.services.event_publisher import (
    publish_dispatch_accepted,
    publish_dispatch_assigned,
    publish_dispatch_completed,
)

logger = logging.getLogger(__name__)

ESCALATION_DELAY_SECONDS = 1800  # 30 minutes
MAX_ESCALATIONS = 3


# ---------------------------------------------------------------------------
# Technician fetching helpers (calls user-service)
# ---------------------------------------------------------------------------


async def _fetch_available_technicians(
    exclude_ids: Optional[list[uuid.UUID]] = None,
) -> list[dict]:
    """
    GET http://smartcity-user-service:8001/api/v1/technicians/?availability_status=available
    Returns list of technician profile dicts, or [] on any error.
    """
    url = f"{settings.USER_SERVICE_URL}/api/v1/technicians/"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url, params={"availability_status": "available"})
            resp.raise_for_status()
            techs = resp.json()
    except Exception as exc:
        logger.warning("Could not fetch technicians from user-service: %s", exc)
        return []

    if exclude_ids:
        exclude_set = {str(tid) for tid in exclude_ids}
        techs = [t for t in techs if str(t.get("user_id") or t.get("id")) not in exclude_set]

    return techs


def _pick_technician(
    technicians: list[dict],
    category: Optional[str],
    incident_latitude: Optional[float] = None,
    incident_longitude: Optional[float] = None,
) -> Optional[dict]:
    """
    Pick the closest available technician whose specialization matches the
    incident category. Technicians without coordinates are only used as a
    fallback when no located technician matches.
    """
    if not technicians or not category:
        return None

    specialized = [t for t in technicians if t.get("specialization") == category]
    if not specialized:
        return None

    if incident_latitude is None or incident_longitude is None:
        return specialized[0]

    located = [
        technician
        for technician in specialized
        if technician.get("latitude") is not None
        and technician.get("longitude") is not None
    ]
    if not located:
        return specialized[0]

    return min(
        located,
        key=lambda technician: _haversine_m(
            incident_latitude,
            incident_longitude,
            float(technician["latitude"]),
            float(technician["longitude"]),
        ),
    )


def _haversine_m(
    latitude1: float,
    longitude1: float,
    latitude2: float,
    longitude2: float,
) -> float:
    """Return the distance in metres between two GPS coordinates."""
    earth_radius_m = 6_371_000
    lat1 = math.radians(latitude1)
    lat2 = math.radians(latitude2)
    delta_lat = math.radians(latitude2 - latitude1)
    delta_lon = math.radians(longitude2 - longitude1)
    a = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin(delta_lon / 2) ** 2
    )
    return earth_radius_m * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


async def _set_technician_availability(
    technician_id: uuid.UUID,
    availability_status: str,
) -> None:
    """
    PATCH http://smartcity-user-service:8001/api/v1/technicians/by-user/{user_id}
    Uses the by-user endpoint since dispatch-service works with user_id, not profile_id.
    """
    url = f"{settings.USER_SERVICE_URL}/api/v1/technicians/by-user/{technician_id}"
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.patch(
                url,
                json={"availability_status": availability_status},
            )
            if resp.status_code not in (200, 204):
                logger.warning(
                    "Set technician %s availability=%s returned %s",
                    technician_id,
                    availability_status,
                    resp.status_code,
                )
    except Exception as exc:
        logger.warning(
            "Could not update technician %s availability: %s", technician_id, exc
        )


# ---------------------------------------------------------------------------
# Event consumer: incident.created
# ---------------------------------------------------------------------------


async def handle_incident_created(event_payload: dict) -> None:
    """
    Consumed from RabbitMQ routing key 'incident.created'.

    Design spec says Dispatch also consumes incident.status_changed where
    new_status == SCORED.  For now we trigger on incident.created (the
    incident-service publishes this right after scoring completes in the same
    transaction, so the incident is already SCORED when this arrives).
    """
    incident_id_str = event_payload.get("incident_id")
    citizen_id_str = event_payload.get("citizen_id")
    category = event_payload.get("category")
    incident_latitude = event_payload.get("latitude")
    incident_longitude = event_payload.get("longitude")

    if not incident_id_str:
        logger.error("incident.created payload missing incident_id: %s", event_payload)
        return

    try:
        incident_id = uuid.UUID(incident_id_str)
        citizen_id = uuid.UUID(citizen_id_str) if citizen_id_str else None
    except (ValueError, TypeError) as exc:
        logger.error("Invalid UUIDs in incident.created payload: %s", exc)
        return

    logger.info(
        "Handling incident.created: incident=%s category=%s", incident_id, category
    )

    technicians = await _fetch_available_technicians()
    tech = _pick_technician(
        technicians,
        category,
        incident_latitude=incident_latitude,
        incident_longitude=incident_longitude,
    )

    if tech is None:
        logger.warning(
            "No available technician for incident %s — will retry on next event",
            incident_id,
        )
        return

    tech_id_raw = tech.get("user_id") or tech.get("id")
    try:
        technician_id = uuid.UUID(str(tech_id_raw))
    except (ValueError, TypeError) as exc:
        logger.error("Could not parse technician_id from user-service response: %s", exc)
        return

    # Create assignment record
    async with AsyncSessionLocal() as session:
        try:
            repo = AssignmentRepository(session)
            assignment = Assignment(
                incident_id=incident_id,
                technician_id=technician_id,
                citizen_id=citizen_id,
                status="pending",
            )
            assignment = await repo.create(assignment)
            await session.commit()
            assignment_id = assignment.id
        except Exception as exc:
            await session.rollback()
            logger.error("Failed to create assignment for incident=%s: %s", incident_id, exc)
            return

    logger.info(
        "Created assignment=%s for incident=%s → technician=%s",
        assignment_id,
        incident_id,
        technician_id,
    )

    # Publish dispatch.assigned
    await publish_dispatch_assigned(incident_id, technician_id, assignment_id, citizen_id)

    # Schedule escalation after 30 min
    asyncio.create_task(
        _escalation_timer(
            assignment_id,
            incident_id,
            citizen_id,
            technician_id,
            category,
            incident_latitude,
            incident_longitude,
        )
    )


# ---------------------------------------------------------------------------
# Escalation
# ---------------------------------------------------------------------------


async def _escalation_timer(
    assignment_id: uuid.UUID,
    incident_id: uuid.UUID,
    citizen_id: Optional[uuid.UUID],
    previous_technician_id: uuid.UUID,
    category: Optional[str] = None,
    incident_latitude: Optional[float] = None,
    incident_longitude: Optional[float] = None,
) -> None:
    """Wait ESCALATION_DELAY_SECONDS then run escalation check."""
    await asyncio.sleep(ESCALATION_DELAY_SECONDS)
    await escalate_assignment(
        assignment_id,
        incident_id,
        citizen_id,
        previous_technician_id,
        category,
        incident_latitude,
        incident_longitude,
    )


async def escalate_assignment(
    assignment_id: uuid.UUID,
    incident_id: uuid.UUID,
    citizen_id: Optional[uuid.UUID],
    previous_technician_id: uuid.UUID,
    category: Optional[str] = None,
    incident_latitude: Optional[float] = None,
    incident_longitude: Optional[float] = None,
) -> None:
    """
    Escalation logic:
    a. Re-read assignment; if status != 'pending', return early (already handled).
    b. Mark old assignment cancelled.
    c. Find next available technician (exclude previous).
    d. If found: create new assignment, publish dispatch.assigned.
    e. If not found: log escalation failure.
    """
    logger.info("Running escalation for assignment=%s incident=%s", assignment_id, incident_id)

    async with AsyncSessionLocal() as session:
        repo = AssignmentRepository(session)
        try:
            assignment = await repo.get_by_id(assignment_id)
            if assignment is None:
                logger.warning("Escalation: assignment=%s not found", assignment_id)
                return

            if assignment.status not in {"pending", "refused"}:
                logger.info(
                    "Escalation skipped: assignment=%s status=%s",
                    assignment_id,
                    assignment.status,
                )
                return

            # Cap escalations at MAX_ESCALATIONS
            if (assignment.escalation_count or 0) >= MAX_ESCALATIONS:
                logger.warning(
                    "Escalation limit reached (%d) for assignment=%s incident=%s — cancelling without re-assign",
                    MAX_ESCALATIONS,
                    assignment_id,
                    incident_id,
                )
                assignment.status = "cancelled"
                assignment.escalated_at = datetime.now(timezone.utc)
                await repo.update(assignment)
                await session.commit()
                return

            # Mark old assignment cancelled
            assignment.status = "cancelled"
            assignment.escalated_at = datetime.now(timezone.utc)
            assignment.escalation_count = (assignment.escalation_count or 0) + 1
            await repo.update(assignment)
            await session.commit()
        except Exception as exc:
            await session.rollback()
            logger.error("Escalation: failed to cancel assignment=%s: %s", assignment_id, exc)
            return

    # Refusals do not carry the incident category/location in the assignment
    # payload, so retrieve them before selecting the next technician.
    if category is None or incident_latitude is None or incident_longitude is None:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                response = await client.get(
                    f"{settings.INCIDENT_SERVICE_URL}/api/v1/incidents/{incident_id}"
                )
                response.raise_for_status()
                incident = response.json()
                category = category or incident.get("category")
                incident_latitude = (
                    incident_latitude
                    if incident_latitude is not None
                    else incident.get("latitude")
                )
                incident_longitude = (
                    incident_longitude
                    if incident_longitude is not None
                    else incident.get("longitude")
                )
        except Exception as exc:
            logger.warning(
                "Escalation: could not fetch incident details for %s: %s",
                incident_id,
                exc,
            )

    # Find next available technician (exclude previous)
    technicians = await _fetch_available_technicians(exclude_ids=[previous_technician_id])
    tech = _pick_technician(
        technicians,
        category,
        incident_latitude=incident_latitude,
        incident_longitude=incident_longitude,
    )

    if tech is None:
        logger.warning(
            "Escalation: no available technician for incident=%s after assignment=%s",
            incident_id,
            assignment_id,
        )
        return

    tech_id_raw = tech.get("user_id") or tech.get("id")
    try:
        new_technician_id = uuid.UUID(str(tech_id_raw))
    except (ValueError, TypeError) as exc:
        logger.error("Escalation: could not parse technician_id: %s", exc)
        return

    # Create new assignment
    async with AsyncSessionLocal() as session:
        repo = AssignmentRepository(session)
        try:
            new_assignment = Assignment(
                incident_id=incident_id,
                technician_id=new_technician_id,
                citizen_id=citizen_id,
                status="pending",
            )
            new_assignment = await repo.create(new_assignment)
            await session.commit()
            new_assignment_id = new_assignment.id
        except Exception as exc:
            await session.rollback()
            logger.error("Escalation: failed to create new assignment: %s", exc)
            return

    logger.info(
        "Escalation: new assignment=%s for incident=%s → technician=%s",
        new_assignment_id,
        incident_id,
        new_technician_id,
    )

    await publish_dispatch_assigned(incident_id, new_technician_id, new_assignment_id, citizen_id)

    # Schedule next escalation
    asyncio.create_task(
        _escalation_timer(
            new_assignment_id,
            incident_id,
            citizen_id,
            new_technician_id,
            category,
            incident_latitude,
            incident_longitude,
        )
    )


# ---------------------------------------------------------------------------
# Acceptance / completion hooks
# ---------------------------------------------------------------------------


async def on_assignment_accepted(assignment: Assignment) -> None:
    """Called when an assignment is transitioned to 'accepted'."""
    await publish_dispatch_accepted(
        incident_id=assignment.incident_id,
        technician_id=assignment.technician_id,
        assignment_id=assignment.id,
        citizen_id=assignment.citizen_id,
    )
    # Mark technician as busy (non-fatal if this fails)
    await _set_technician_availability(assignment.technician_id, "busy")


async def on_assignment_completed(assignment: Assignment) -> None:
    """Called when an assignment is transitioned to 'completed'."""
    # Publish dispatch.completed so incident-service transitions ACCEPTED -> RESOLVED.
    await publish_dispatch_completed(
        incident_id=assignment.incident_id,
        technician_id=assignment.technician_id,
        assignment_id=assignment.id,
        citizen_id=assignment.citizen_id,
    )
    # Mark technician as available again
    await _set_technician_availability(assignment.technician_id, "available")

    # After becoming available, look for unassigned SCORED incidents and assign one
    asyncio.create_task(_retry_pending_incidents(assignment.technician_id))


async def _retry_pending_incidents(technician_id: uuid.UUID) -> None:
    """
    When a technician becomes available, fetch SCORED incidents with no active assignment
    and assign the first matching one to this technician.
    """
    await asyncio.sleep(1)  # small delay to let the availability update propagate

    url = f"{settings.INCIDENT_SERVICE_URL}/api/v1/incidents/?status=SCORED&limit=50"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            scored_incidents = resp.json()
    except Exception as exc:
        logger.warning("Could not fetch SCORED incidents: %s", exc)
        return

    if not scored_incidents:
        logger.info("No SCORED incidents waiting for technician %s", technician_id)
        return

    # Check which incidents already have an active assignment
    async with AsyncSessionLocal() as session:
        repo = AssignmentRepository(session)
        for incident in scored_incidents:
            incident_id_str = incident.get("id")
            if not incident_id_str:
                continue
            try:
                incident_id = uuid.UUID(incident_id_str)
            except (ValueError, TypeError):
                continue

            # Check if there's already a pending/accepted assignment
            existing = await repo.get_pending_by_incident(incident_id)
            if existing:
                continue  # already assigned

            # Try to assign this incident to the now-available technician
            category = incident.get("category")
            citizen_id_str = incident.get("citizen_id")
            try:
                citizen_id = uuid.UUID(citizen_id_str) if citizen_id_str else None
            except (ValueError, TypeError):
                citizen_id = None

            # Verify technician specialization matches
            technicians = await _fetch_available_technicians()
            tech = _pick_technician(
                technicians,
                category,
                incident_latitude=incident.get("latitude"),
                incident_longitude=incident.get("longitude"),
            )
            if tech is None:
                continue

            tech_id_raw = tech.get("user_id") or tech.get("id")
            try:
                assigned_tech_id = uuid.UUID(str(tech_id_raw))
            except (ValueError, TypeError):
                continue

            # Create assignment
            try:
                assignment = Assignment(
                    incident_id=incident_id,
                    technician_id=assigned_tech_id,
                    citizen_id=citizen_id,
                    status="pending",
                )
                assignment = await repo.create(assignment)
                await session.commit()
                logger.info(
                    "Retry: assigned incident=%s to technician=%s",
                    incident_id, assigned_tech_id,
                )
                await publish_dispatch_assigned(incident_id, assigned_tech_id, assignment.id, citizen_id)
                # Only assign one incident per retry cycle
                break
            except Exception as exc:
                await session.rollback()
                logger.error("Retry: failed to create assignment: %s", exc)


async def on_assignment_refused(assignment: Assignment) -> None:
    """Called when a technician refuses an assignment.
    Triggers immediate escalation in the background — does not block the HTTP response.
    """
    logger.info(
        "Assignment %s refused by technician %s — triggering immediate escalation",
        assignment.id,
        assignment.technician_id,
    )
    # Run escalation in background so the PATCH /assignments/{id} response is not blocked
    asyncio.create_task(
        escalate_assignment(
            assignment_id=assignment.id,
            incident_id=assignment.incident_id,
            citizen_id=assignment.citizen_id,
            previous_technician_id=assignment.technician_id,
        )
    )


# ---------------------------------------------------------------------------
# Event consumer: incident.status_changed
# ---------------------------------------------------------------------------


async def handle_incident_status_changed(event_payload: dict) -> None:
    """
    Consumed from RabbitMQ routing key 'incident.status_changed'.

    - If new_status in (RESOLVED, CANCELLED): cancel any pending assignment for the incident.
    - If new_status == SCORED: could also trigger assignment here, but we rely on
      incident.created for initial dispatch since SCORED follows CREATED immediately.
    """
    incident_id_str = event_payload.get("incident_id")
    new_status = event_payload.get("new_status", "")

    if not incident_id_str:
        logger.error("incident.status_changed payload missing incident_id: %s", event_payload)
        return

    terminal_states = {"RESOLVED", "CANCELLED"}
    if new_status.upper() not in terminal_states:
        return  # Nothing to do for non-terminal transitions

    try:
        incident_id = uuid.UUID(incident_id_str)
    except (ValueError, TypeError) as exc:
        logger.error("Invalid incident_id in incident.status_changed: %s", exc)
        return

    logger.info(
        "Cancelling pending assignment for incident=%s (status→%s)",
        incident_id,
        new_status,
    )

    async with AsyncSessionLocal() as session:
        repo = AssignmentRepository(session)
        try:
            assignment = await repo.get_pending_by_incident(incident_id)
            if assignment is None:
                return
            assignment.status = "cancelled"
            await repo.update(assignment)
            await session.commit()
            logger.info(
                "Cancelled pending assignment=%s for incident=%s",
                assignment.id,
                incident_id,
            )
        except Exception as exc:
            await session.rollback()
            logger.error(
                "Failed to cancel assignment for incident=%s: %s", incident_id, exc
            )
