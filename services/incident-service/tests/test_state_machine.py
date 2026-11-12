"""
State machine tests for the incident-service.

All tests use the service layer directly with a mocked IncidentRepository,
so no live database or RabbitMQ is required.
"""
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.models.incident import Incident
from app.repositories.incident_repository import IncidentRepository
from app.schemas.incident import IncidentUpdate
from app.services.incident_service import IncidentService


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_incident(
    status: str = "CREATED",
    version: int = 0,
    incident_id: uuid.UUID | None = None,
) -> Incident:
    """Create an in-memory Incident ORM object (no DB needed)."""
    inc = Incident(
        id=incident_id or uuid.uuid4(),
        citizen_id=uuid.uuid4(),
        title="Test incident",
        description="Description",
        category="safety",
        latitude=48.8566,
        longitude=2.3522,
        status=status,
        priority="low",
        version=version,
    )
    # SQLAlchemy sets server defaults only in DB; set them manually for tests
    now = datetime.now(timezone.utc)
    inc.created_at = now
    inc.updated_at = now
    return inc


def _make_service(incident: Incident) -> IncidentService:
    """Build a service backed by a mock repository that holds a single incident."""
    session = MagicMock()

    # flush/refresh are awaited by the repository
    session.flush = AsyncMock()
    session.refresh = AsyncMock()

    repo = MagicMock(spec=IncidentRepository)
    repo.session = session

    async def _get_by_id(inc_id):
        return incident if inc_id == incident.id else None

    async def _update(inc):
        session.flush.return_value = None
        session.refresh.return_value = None
        # Simulate refresh: return same object unchanged
        return inc

    repo.get_by_id = AsyncMock(side_effect=_get_by_id)
    repo.update = AsyncMock(side_effect=_update)

    return IncidentService(repo)


# ---------------------------------------------------------------------------
# test_cancel_from_created
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_cancel_from_created():
    """CREATED → CANCELLED is an allowed transition."""
    inc = _make_incident(status="CREATED", version=0)
    service = _make_service(inc)

    # Mock the event publisher so it doesn't try to connect to RabbitMQ
    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        result = await service.update_incident(
            inc.id, IncidentUpdate(status="CANCELLED")
        )

    assert result.status == "CANCELLED"


# ---------------------------------------------------------------------------
# test_cancel_from_dispatched
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_cancel_from_dispatched():
    """DISPATCHED → CANCELLED is an allowed transition."""
    inc = _make_incident(status="DISPATCHED", version=2)
    service = _make_service(inc)

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        result = await service.update_incident(
            inc.id, IncidentUpdate(status="CANCELLED")
        )

    assert result.status == "CANCELLED"


# ---------------------------------------------------------------------------
# test_invalid_transition
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_invalid_transition():
    """ACCEPTED → CREATED is not an allowed transition; expect HTTP 422."""
    from fastapi import HTTPException

    inc = _make_incident(status="ACCEPTED", version=3)
    service = _make_service(inc)

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        with pytest.raises(HTTPException) as exc_info:
            await service.update_incident(
                inc.id, IncidentUpdate(status="CREATED")
            )

    assert exc_info.value.status_code == 422


# ---------------------------------------------------------------------------
# test_terminal_state_immutable
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_terminal_state_immutable():
    """Any transition away from RESOLVED raises HTTP 422."""
    from fastapi import HTTPException

    inc = _make_incident(status="RESOLVED", version=5)
    service = _make_service(inc)

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        with pytest.raises(HTTPException) as exc_info:
            await service.update_incident(
                inc.id, IncidentUpdate(status="CANCELLED")
            )

    assert exc_info.value.status_code == 422


@pytest.mark.asyncio
async def test_cancelled_is_terminal():
    """CANCELLED → SCORED raises HTTP 422 (CANCELLED is a terminal state)."""
    from fastapi import HTTPException

    inc = _make_incident(status="CANCELLED", version=1)
    service = _make_service(inc)

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        with pytest.raises(HTTPException) as exc_info:
            await service.update_incident(
                inc.id, IncidentUpdate(status="SCORED")
            )

    assert exc_info.value.status_code == 422


# ---------------------------------------------------------------------------
# test_optimistic_locking
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_optimistic_locking_conflict():
    """
    Providing an expected_version that does not match the current version
    raises HTTP 409 Conflict.
    """
    from fastapi import HTTPException

    inc = _make_incident(status="CREATED", version=2)
    service = _make_service(inc)

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        with pytest.raises(HTTPException) as exc_info:
            await service.update_incident(
                inc.id,
                IncidentUpdate(status="CANCELLED", expected_version=0),  # wrong version
            )

    assert exc_info.value.status_code == 409


# ---------------------------------------------------------------------------
# test_version_increments
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_version_increments_on_valid_transition():
    """A successful status transition increments version by 1."""
    inc = _make_incident(status="CREATED", version=1)
    original_version = inc.version
    service = _make_service(inc)

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        result = await service.update_incident(
            inc.id, IncidentUpdate(status="CANCELLED")
        )

    assert result.version == original_version + 1


@pytest.mark.asyncio
async def test_version_correct_expected_version_accepted():
    """Providing the correct expected_version allows the transition to proceed."""
    inc = _make_incident(status="SCORED", version=3)
    service = _make_service(inc)

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        result = await service.update_incident(
            inc.id,
            IncidentUpdate(status="CANCELLED", expected_version=3),  # correct version
        )

    assert result.status == "CANCELLED"
    assert result.version == 4


# ---------------------------------------------------------------------------
# test: cancel event on terminal state is ignored by transition_status
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_transition_status_ignored_when_cancelled():
    """
    transition_status() silently ignores the event when the incident is
    already in a terminal state (e.g., CANCELLED).
    """
    inc = _make_incident(status="CANCELLED", version=2)
    service = _make_service(inc)

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        result = await service.transition_status(inc.id, "ACCEPTED")

    # Stays CANCELLED — no update was applied
    assert result.status == "CANCELLED"
    service.repository.update.assert_not_awaited()
