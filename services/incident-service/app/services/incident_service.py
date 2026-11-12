import math
import uuid
import logging
from datetime import datetime, timezone, timedelta
import unicodedata
from fastapi import HTTPException, status
from sqlalchemy import select, func, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.incident import Incident
from app.models.priority_score import PriorityScore
from app.repositories.incident_repository import IncidentRepository
from app.schemas.incident import IncidentCreate, IncidentUpdate
from app.messaging.publisher import publish_event

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# State machine
# ---------------------------------------------------------------------------

ALLOWED_TRANSITIONS: dict[str, list[str]] = {
    "CREATED":    ["SCORED", "CANCELLED"],
    "SCORED":     ["DISPATCHED", "CANCELLED"],
    "DISPATCHED": ["ACCEPTED", "CANCELLED"],
    "ACCEPTED":   ["RESOLVED", "CANCELLED"],
    "RESOLVED":   [],
    "CANCELLED":  [],
}

TERMINAL_STATES: set[str] = {"RESOLVED", "CANCELLED"}

# ---------------------------------------------------------------------------
# Priority scoring constants
# ---------------------------------------------------------------------------

BASE_SCORES: dict[str, float] = {
    "fire":          80.0,
    "public_safety": 70.0,
    "electricity":   60.0,
    "water_leak":    50.0,
    "road_damage":   40.0,
    "garbage":       30.0,
    "other":         20.0,
    # categories used elsewhere in the project, kept for compatibility
    "infrastructure": 70.0,
    "safety":         90.0,
    "environment":    50.0,
    "social":         40.0,
}

_DEFAULT_BASE_SCORE = 20.0  # unknown category is treated like "other"

# Urgency bonus: same-category incidents nearby, recent enough
URGENCY_RADIUS_M = 500.0
URGENCY_WINDOW_H = 24
URGENCY_STEP = 5.0
URGENCY_CAP = 20.0

# Duplicate: same category, close and very recent.
# DUPLICATE_RADIUS_M / DUPLICATE_WINDOW_H must stay <= the urgency ones,
# because duplicates are searched inside the "nearby" list.
DUPLICATE_RADIUS_M = 200.0   # réduire à 200m (plus strict)
DUPLICATE_WINDOW_H = 1        # réduire à 1h



def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Return distance in metres between two lat/lon points."""
    R = 6_371_000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


def _priority_label(score: float) -> str:
    if score >= 80:
        return "critical"
    if score >= 60:
        return "high"
    if score >= 40:
        return "medium"
    return "low"


def _bbox_deltas_deg(lat: float, radius_m: float) -> tuple[float, float]:
    """Half-sizes of a bounding box, in DEGREES, for a radius in metres."""
    R = 6_371_000.0
    cos_lat = math.cos(math.radians(lat)) or 1e-9
    return (
        math.degrees(radius_m / R),
        math.degrees(radius_m / (R * cos_lat)),
    )


def _is_recent(moment: datetime | None, hours: float) -> bool:
    if moment is None:
        return False
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment >= datetime.now(timezone.utc) - timedelta(hours=hours)


async def _find_nearby(session: AsyncSession, incident: Incident) -> list[Incident]:
    """Same-category, non-cancelled incidents within URGENCY_RADIUS_M,
    created in the last URGENCY_WINDOW_H hours."""
    lat = incident.latitude or 0.0
    lon = incident.longitude or 0.0

    # Bounding-box pre-filter (in degrees), then exact Haversine below
    lat_delta, lon_delta = _bbox_deltas_deg(lat, URGENCY_RADIUS_M)
    cutoff = datetime.now(timezone.utc) - timedelta(hours=URGENCY_WINDOW_H)

    stmt = select(Incident).where(
        Incident.category == incident.category,
        Incident.latitude.between(lat - lat_delta, lat + lat_delta),
        Incident.longitude.between(lon - lon_delta, lon + lon_delta),
        Incident.created_at >= cutoff,
        Incident.id != incident.id,
        Incident.status != "CANCELLED",
    )
    result = await session.execute(stmt)
    candidates = result.scalars().all()

    return [
        c
        for c in candidates
        if c.latitude is not None
        and c.longitude is not None
        and _haversine_m(lat, lon, c.latitude, c.longitude) <= URGENCY_RADIUS_M
    ]


def _find_duplicate(incident: Incident, nearby: list[Incident]) -> Incident | None:
    """Closest still-open incident within DUPLICATE_RADIUS_M and DUPLICATE_WINDOW_H, or None."""
    if incident.latitude is None or incident.longitude is None:
        return None

    def dist(c: Incident) -> float:
        return _haversine_m(incident.latitude, incident.longitude, c.latitude, c.longitude)

    close = [
        c
        for c in nearby
        if c.status != "RESOLVED"
        and _is_recent(c.created_at, DUPLICATE_WINDOW_H)
        and dist(c) <= DUPLICATE_RADIUS_M
    ]
    return min(close, key=dist, default=None)


# The citizen app sends French labels; the scoring rules use English codes.
# Keys are lowercase without accents. Only the score uses this mapping,
# the category stored in the database is left untouched.
CATEGORY_ALIASES: dict[str, str] = {
    "voirie": "road_damage",
    "eclairage public": "electricity",
    "dechets": "garbage",
    "espaces verts": "other",
    "eau": "water_leak",
    "bruit": "other",
    "securite": "public_safety",
    "autre": "other",
}


def _score_category(raw: str | None) -> str:
    """Normalise a category (case, accents) and map site labels to scoring codes."""
    text = unicodedata.normalize("NFKD", raw or "").encode("ascii", "ignore").decode("ascii")
    key = text.strip().lower()
    return CATEGORY_ALIASES.get(key, key)


async def _compute_priority(
    session: AsyncSession,
    incident: Incident,
    nearby: list[Incident] | None = None,
) -> tuple[float, float, float, int]:
    """
    Returns (score, base_score, urgency_bonus, nearby_count).
    Runs synchronously inside the create transaction.
    """
    if nearby is None:
        nearby = await _find_nearby(session, incident)

    category = _score_category(incident.category)
    base_score = BASE_SCORES.get(category, _DEFAULT_BASE_SCORE)
    nearby_count = len(nearby)

    urgency_bonus = min(nearby_count * URGENCY_STEP, URGENCY_CAP)
    score = base_score + urgency_bonus
    return score, base_score, urgency_bonus, nearby_count


class IncidentService:
    def __init__(self, repository: IncidentRepository) -> None:
        self.repository = repository

    async def list_incidents(
        self,
        skip: int = 0,
        limit: int = 100,
        status: str | None = None,
        citizen_id: uuid.UUID | None = None,
    ) -> list[Incident]:
        return await self.repository.get_all(
            skip=skip, limit=limit, status=status, citizen_id=citizen_id
        )

    async def get_incident(self, incident_id: uuid.UUID) -> Incident:
        incident = await self.repository.get_by_id(incident_id)
        if not incident:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Incident {incident_id} not found",
            )
        return incident

    async def create_incident(self, data: IncidentCreate) -> Incident:
        session: AsyncSession = self.repository.session

        # Sérialise les créations simultanées d'une même catégorie :
        # la 2e requête attend la fin de la 1re, puis voit son incident
        # et est détectée comme doublon. Le verrou est libéré au commit.
        await session.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:k))"),
            {"k": f"incident-create:{data.category}"},
        )

        incident = Incident(
            citizen_id=data.citizen_id,
            title=data.title,
            description=data.description,
            category=data.category,
            latitude=data.latitude,
            longitude=data.longitude,
            address=data.address,
            status="CREATED",
            priority="low",
            version=0,
        )
        incident = await self.repository.create(incident)

        nearby = await _find_nearby(session, incident)

        # --- Step 1: duplicate detection ---
        # A duplicate is closed right away and never reaches dispatch.
        original = _find_duplicate(incident, nearby)
        if original:
            incident.duplicate_of_id = original.id
            incident.priority = original.priority
            incident.status = "CANCELLED"
            incident.version += 1
            await session.flush()
            await session.refresh(incident)
            return incident

        # --- Step 2: priority scoring (synchronous, same transaction) ---
        score, base_score, urgency_bonus, nearby_count = await _compute_priority(
            session, incident, nearby
        )
        priority_label = _priority_label(score)

        ps = PriorityScore(
            incident_id=incident.id,
            score=score,
            base_score=base_score,
            urgency_bonus=urgency_bonus,
            nearby_count=nearby_count,
            reason=f"category={incident.category} base={base_score} urgency={urgency_bonus}",
        )
        session.add(ps)

        # Update incident: priority label + advance to SCORED
        incident.priority = priority_label
        incident.status = "SCORED"
        incident.version += 1
        await session.flush()
        await session.refresh(incident)

        # Publish incident.created event
        try:
            await publish_event(
                "incident.created",
                {
                    "incident_id": str(incident.id),
                    "citizen_id": str(incident.citizen_id),
                    "category": incident.category,
                    "latitude": incident.latitude,
                    "longitude": incident.longitude,
                    "priority": incident.priority,
                    "score": score,
                },
            )
        except Exception as exc:
            logger.warning("Failed to publish incident.created: %s", exc)

        return incident

    async def update_incident(
        self, incident_id: uuid.UUID, data: IncidentUpdate
    ) -> Incident:
        incident = await self.get_incident(incident_id)
        old_status = incident.status
        update_data = data.model_dump(exclude_unset=True)

        # --- Optimistic locking for status transitions ---
        new_status_raw = update_data.get("status")
        if new_status_raw is not None:
            new_status = (
                new_status_raw.value
                if hasattr(new_status_raw, "value")
                else str(new_status_raw)
            )
            # Validate transition
            allowed = ALLOWED_TRANSITIONS.get(old_status, [])
            if new_status != old_status and new_status not in allowed:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=(
                        f"Transition {old_status} → {new_status} is not allowed. "
                        f"Allowed: {allowed}"
                    ),
                )
            # Optimistic locking check
            expected_version = update_data.pop("expected_version", None)
            if expected_version is not None and incident.version != expected_version:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=(
                        f"Version conflict: expected {expected_version}, "
                        f"current {incident.version}. Re-fetch and retry."
                    ),
                )
            update_data["status"] = new_status
        else:
            update_data.pop("expected_version", None)

        # Apply non-status fields
        for field, value in update_data.items():
            if field == "status":
                continue
            setattr(incident, field, value.value if hasattr(value, "value") else value)

        # Apply status last, increment version
        if new_status_raw is not None:
            incident.status = update_data["status"]
            incident.version += 1

        incident = await self.repository.update(incident)

        if "status" in update_data and incident.status != old_status:
            try:
                await publish_event(
                    "incident.status_changed",
                    {
                        "incident_id": str(incident.id),
                        "old_status": old_status,
                        "new_status": incident.status,
                        "version": incident.version,
                    },
                )
            except Exception as exc:
                logger.warning("Failed to publish incident.status_changed: %s", exc)

        return incident

    async def transition_status(
        self,
        incident_id: uuid.UUID,
        new_status: str,
        technician_id: uuid.UUID | None = None,
    ) -> Incident:
        """
        Internal transition used by event consumers.
        Silently ignores the event if the incident is already in a terminal state.
        Uses optimistic locking with a simple retry (event consumers call this).
        """
        incident = await self.get_incident(incident_id)
        if incident.status in TERMINAL_STATES:
            logger.info(
                "Ignoring transition to %s for incident %s: already in terminal state %s",
                new_status, incident_id, incident.status,
            )
            return incident

        allowed = ALLOWED_TRANSITIONS.get(incident.status, [])
        if new_status not in allowed:
            logger.warning(
                "Event-driven transition %s → %s not allowed for incident %s",
                incident.status, new_status, incident_id,
            )
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=(
                    f"Transition {incident.status} → {new_status} is not allowed. "
                    f"Allowed: {allowed}"
                ),
            )

        old_status = incident.status
        incident.status = new_status
        incident.version += 1
        if technician_id is not None:
            incident.assigned_technician_id = technician_id

        incident = await self.repository.update(incident)

        try:
            await publish_event(
                "incident.status_changed",
                {
                    "incident_id": str(incident.id),
                    "old_status": old_status,
                    "new_status": incident.status,
                    "version": incident.version,
                },
            )
        except Exception as exc:
            logger.warning("Failed to publish incident.status_changed: %s", exc)

        return incident

    async def delete_incident(self, incident_id: uuid.UUID) -> None:
        incident = await self.get_incident(incident_id)

        # Publish incident.status_changed with CANCELLED before deletion so that
        # dispatch-service cancels any pending assignment and notification-service
        # cleans up related notifications.
        try:
            await publish_event(
                "incident.status_changed",
                {
                    "incident_id": str(incident.id),
                    "old_status": incident.status,
                    "new_status": "CANCELLED",
                    "version": incident.version,
                },
            )
        except Exception as exc:
            logger.warning("Failed to publish incident.status_changed on delete: %s", exc)

        await self.repository.delete(incident)