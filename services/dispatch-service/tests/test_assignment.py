"""
Assignment tests for the dispatch-service.

Tests:
1. Accepting an assignment publishes dispatch.accepted via event_publisher.
2. Creating an assignment requires at least some payload (no bare auth test,
   since the gateway handles auth — we verify that a missing body returns 422).
3. Updating to 'accepted' status triggers on_assignment_accepted lifecycle hook.
4. Updating to 'completed' status triggers on_assignment_completed lifecycle hook.
"""
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import AsyncClient, ASGITransport

from app.main import app
from app.core.database import get_db
from app.models.assignment import Assignment
from app.repositories.assignment_repository import AssignmentRepository
from app.services.assignment_service import AssignmentService


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_assignment(status: str = "pending") -> Assignment:
    now = datetime.now(timezone.utc)
    asgn = Assignment(
        id=uuid.uuid4(),
        incident_id=uuid.uuid4(),
        technician_id=uuid.uuid4(),
        citizen_id=uuid.uuid4(),
        status=status,
        escalation_count=0,
    )
    asgn.assigned_at = now
    asgn.accepted_at = None
    asgn.completed_at = None
    asgn.escalated_at = None
    return asgn


def _make_service_with_assignment(assignment: Assignment) -> AssignmentService:
    session = MagicMock()
    session.flush = AsyncMock()
    session.refresh = AsyncMock()

    repo = MagicMock(spec=AssignmentRepository)
    repo.session = session

    async def _get_by_id(aid):
        return assignment if aid == assignment.id else None

    async def _update(asgn):
        return asgn

    async def _create(asgn):
        return asgn

    repo.get_by_id = AsyncMock(side_effect=_get_by_id)
    repo.update = AsyncMock(side_effect=_update)
    repo.create = AsyncMock(side_effect=_create)

    return AssignmentService(repo)


# ---------------------------------------------------------------------------
# test_assignment_acceptance_publishes_event (service-layer)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_assignment_acceptance_publishes_dispatch_accepted():
    """
    When an assignment is updated to 'accepted', on_assignment_accepted
    is called which publishes dispatch.accepted via event_publisher.
    """
    assignment = _make_assignment(status="pending")
    service = _make_service_with_assignment(assignment)

    published_events: list[tuple[str, dict]] = []

    async def _fake_publish(routing_key: str, payload: dict) -> None:
        published_events.append((routing_key, payload))

    with (
        patch(
            "app.services.event_publisher.publish_event",
            new_callable=AsyncMock,
            side_effect=_fake_publish,
        ),
        # _set_technician_availability makes an HTTP call — mock it out
        patch(
            "app.services.dispatch_service._set_technician_availability",
            new_callable=AsyncMock,
        ),
    ):
        from app.schemas.assignment import AssignmentUpdate

        result = await service.update_assignment(
            assignment.id, AssignmentUpdate(status="accepted")
        )

    assert result.status == "accepted"
    assert len(published_events) == 1
    routing_key, payload = published_events[0]
    assert routing_key == "dispatch.accepted"
    assert payload["incident_id"] == str(assignment.incident_id)
    assert payload["technician_id"] == str(assignment.technician_id)
    assert payload["assignment_id"] == str(assignment.id)


# ---------------------------------------------------------------------------
# test_assignment_acceptance_no_event_when_already_accepted (idempotency)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_no_event_if_status_unchanged():
    """
    If the assignment is already 'accepted' and we PATCH to 'accepted' again,
    no lifecycle hook fires (old_status == new_status).
    """
    assignment = _make_assignment(status="accepted")
    service = _make_service_with_assignment(assignment)

    published_events: list = []

    async def _fake_publish(routing_key: str, payload: dict) -> None:
        published_events.append((routing_key, payload))

    with (
        patch(
            "app.services.event_publisher.publish_event",
            new_callable=AsyncMock,
            side_effect=_fake_publish,
        ),
        patch(
            "app.services.dispatch_service._set_technician_availability",
            new_callable=AsyncMock,
        ),
    ):
        from app.schemas.assignment import AssignmentUpdate

        await service.update_assignment(
            assignment.id, AssignmentUpdate(status="accepted")
        )

    assert len(published_events) == 0


# ---------------------------------------------------------------------------
# test_assignment_completed_marks_technician_available (service layer)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_assignment_completed_marks_technician_available():
    """
    Transitioning to 'completed' should publish dispatch.completed and call
    _set_technician_availability with 'available' (via on_assignment_completed).
    """
    assignment = _make_assignment(status="accepted")
    service = _make_service_with_assignment(assignment)

    availability_calls: list[tuple[uuid.UUID, str]] = []
    published_events: list[tuple[str, dict]] = []

    async def _fake_set_availability(tech_id: uuid.UUID, status: str) -> None:
        availability_calls.append((tech_id, status))

    async def _fake_publish(routing_key: str, payload: dict) -> None:
        published_events.append((routing_key, payload))

    with (
        patch(
            "app.services.dispatch_service._set_technician_availability",
            new_callable=AsyncMock,
            side_effect=_fake_set_availability,
        ),
        patch(
            "app.services.event_publisher.publish_event",
            new_callable=AsyncMock,
            side_effect=_fake_publish,
        ),
    ):
        from app.schemas.assignment import AssignmentUpdate

        result = await service.update_assignment(
            assignment.id, AssignmentUpdate(status="completed")
        )

    assert result.status == "completed"
    assert len(availability_calls) == 1
    tech_id, avail_status = availability_calls[0]
    assert tech_id == assignment.technician_id
    assert avail_status == "available"

    # on_assignment_completed publishes dispatch.completed before marking the
    # technician available again.
    assert len(published_events) == 1
    routing_key, payload = published_events[0]
    assert routing_key == "dispatch.completed"
    assert payload["incident_id"] == str(assignment.incident_id)
    assert payload["technician_id"] == str(assignment.technician_id)
    assert payload["assignment_id"] == str(assignment.id)


# ---------------------------------------------------------------------------
# test_create_assignment_requires_body (HTTP layer)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_create_assignment_requires_valid_body():
    """
    POST /api/v1/assignments/ with an empty body returns 422 Unprocessable Entity.
    No DB call is needed; Pydantic validation fires before any handler logic.
    """
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test"
    ) as client:
        response = await client.post(
            "/api/v1/assignments/",
            json={},  # missing required fields: incident_id, technician_id
        )

    assert response.status_code == 422


# ---------------------------------------------------------------------------
# test_list_assignments_succeeds_without_incident_ids (HTTP layer)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_list_assignments_returns_200_with_mocked_db():
    """
    GET /api/v1/assignments/ with a mocked DB (no postgres) returns 200.
    """
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = []

    mock_db = MagicMock()
    mock_db.execute = AsyncMock(return_value=mock_result)
    mock_db.commit = AsyncMock()
    mock_db.rollback = AsyncMock()
    mock_db.close = AsyncMock()

    async def override_get_db():
        yield mock_db

    app.dependency_overrides[get_db] = override_get_db

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            response = await client.get("/api/v1/assignments/")
    finally:
        app.dependency_overrides.pop(get_db, None)

    assert response.status_code == 200
    assert response.json() == []


# ---------------------------------------------------------------------------
# test_get_assignment_404_when_not_found (HTTP layer with mocked DB)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_get_assignment_returns_404_when_not_found():
    """
    GET /api/v1/assignments/{unknown_id} returns 404 when the DB returns None.
    """
    mock_result = MagicMock()
    mock_result.scalar_one_or_none.return_value = None

    mock_db = MagicMock()
    mock_db.execute = AsyncMock(return_value=mock_result)
    mock_db.commit = AsyncMock()
    mock_db.rollback = AsyncMock()
    mock_db.close = AsyncMock()

    async def override_get_db():
        yield mock_db

    app.dependency_overrides[get_db] = override_get_db

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test"
        ) as client:
            response = await client.get(f"/api/v1/assignments/{uuid.uuid4()}")
    finally:
        app.dependency_overrides.pop(get_db, None)

    assert response.status_code == 404
