"""
Dashboard endpoint tests for /api/v1/incidents/dashboard.

Tests use FastAPI's dependency_overrides to inject a mocked DB session,
and patch httpx calls to external services.  No live infrastructure needed.
"""
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import AsyncClient, ASGITransport, Response

from app.main import app
from app.core.database import get_db

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

ADMIN_HEADERS = {"X-User-Role": "admin"}
CITIZEN_HEADERS = {"X-User-Role": "citizen"}
TECHNICIAN_HEADERS = {"X-User-Role": "technician"}

DASHBOARD_URL = "/api/v1/incidents/dashboard"


def _make_fake_incident(status: str = "CREATED") -> MagicMock:
    inc = MagicMock()
    inc.id = uuid.uuid4()
    inc.title = "Test incident"
    inc.category = "safety"
    inc.status = status
    inc.priority = "high"
    inc.citizen_id = uuid.uuid4()
    inc.created_at = datetime.now(timezone.utc)
    return inc


def _make_mock_db(fake_incidents: list, total: int = 0, status_rows: list | None = None):
    """
    Return a mock AsyncSession whose execute() returns predictable results
    for the three dashboard queries in order:
      1. status GROUP BY
      2. COUNT(*) total
      3. recent incidents
    """
    if status_rows is None:
        status_rows = []

    mock_total_scalar = MagicMock()
    mock_total_scalar.scalar_one_or_none.return_value = total

    mock_recent_result = MagicMock()
    mock_recent_result.scalars.return_value.all.return_value = fake_incidents

    call_count = [0]
    execute_results = [
        MagicMock(__iter__=lambda s: iter(status_rows)),
        mock_total_scalar,
        mock_recent_result,
    ]

    async def _fake_execute(stmt):
        idx = min(call_count[0], len(execute_results) - 1)
        call_count[0] += 1
        return execute_results[idx]

    mock_db = MagicMock()
    mock_db.execute = AsyncMock(side_effect=_fake_execute)
    return mock_db


# ---------------------------------------------------------------------------
# Role-based access control — these use the real app client (no DB needed
# because the role check fires before any DB call)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_dashboard_requires_admin_citizen_gets_403(client):
    """A citizen cannot access the dashboard; expects 403 Forbidden."""
    response = await client.get(DASHBOARD_URL, headers=CITIZEN_HEADERS)
    assert response.status_code == 403


@pytest.mark.asyncio
async def test_dashboard_requires_admin_technician_gets_403(client):
    """A technician cannot access the dashboard; expects 403 Forbidden."""
    response = await client.get(DASHBOARD_URL, headers=TECHNICIAN_HEADERS)
    assert response.status_code == 403


@pytest.mark.asyncio
async def test_dashboard_requires_admin_no_role_gets_403(client):
    """Missing role header is treated as non-admin; expects 403 Forbidden."""
    response = await client.get(DASHBOARD_URL)
    assert response.status_code == 403


# ---------------------------------------------------------------------------
# Response shape (admin access) — uses dependency_overrides for DB
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_dashboard_returns_correct_shape():
    """
    Admin gets 200 with the documented keys:
    incidents_by_status, recent_incidents_with_assignment,
    total_incidents, unread_notification_count.
    """
    fake_incidents = [_make_fake_incident("CREATED"), _make_fake_incident("SCORED")]
    mock_status_rows = [
        MagicMock(status="CREATED", cnt=2),
        MagicMock(status="SCORED", cnt=1),
    ]
    mock_db = _make_mock_db(fake_incidents, total=3, status_rows=mock_status_rows)

    async def override_get_db():
        yield mock_db

    app.dependency_overrides[get_db] = override_get_db

    # Mock httpx calls to dispatch + notification services
    dispatch_json = [
        {
            "id": str(uuid.uuid4()),
            "incident_id": str(fake_incidents[0].id),
            "technician_id": str(uuid.uuid4()),
            "status": "pending",
            "assigned_at": datetime.now(timezone.utc).isoformat(),
        }
    ]
    notification_json = {"count": 5}

    call_order = [0]

    async def _mock_get(url, **kwargs):
        idx = call_order[0]
        call_order[0] += 1
        if idx == 0:
            return Response(200, json=dispatch_json)
        return Response(200, json=notification_json)

    mock_http_client = MagicMock()
    mock_http_client.get = AsyncMock(side_effect=_mock_get)

    try:
        with patch("app.routers.incidents.httpx.AsyncClient") as mock_cls:
            mock_cls.return_value.__aenter__ = AsyncMock(return_value=mock_http_client)
            mock_cls.return_value.__aexit__ = AsyncMock(return_value=False)

            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://test"
            ) as client:
                response = await client.get(DASHBOARD_URL, headers=ADMIN_HEADERS)
    finally:
        app.dependency_overrides.pop(get_db, None)

    assert response.status_code == 200
    data = response.json()

    assert "incidents_by_status" in data
    assert "recent_incidents_with_assignment" in data
    assert "total_incidents" in data
    assert "unread_notification_count" in data

    by_status = data["incidents_by_status"]
    for state in ("CREATED", "SCORED", "DISPATCHED", "ACCEPTED", "RESOLVED", "CANCELLED"):
        assert state in by_status, f"Missing state key: {state}"

    assert isinstance(data["recent_incidents_with_assignment"], list)
    assert isinstance(data["total_incidents"], int)
    assert data["total_incidents"] >= 0
    assert isinstance(data["unread_notification_count"], int)
    assert data["unread_notification_count"] >= 0


@pytest.mark.asyncio
async def test_dashboard_gracefully_handles_dispatch_unavailable():
    """
    When dispatch-service and notification-service are unreachable, the
    dashboard still returns 200 with empty assignment data.
    """
    fake_incidents = [_make_fake_incident("DISPATCHED")]
    mock_db = _make_mock_db(
        fake_incidents,
        total=1,
        status_rows=[MagicMock(status="DISPATCHED", cnt=1)],
    )

    async def override_get_db():
        yield mock_db

    app.dependency_overrides[get_db] = override_get_db

    try:
        # httpx.AsyncClient raises on instantiation (network error simulation)
        with patch(
            "app.routers.incidents.httpx.AsyncClient",
            side_effect=Exception("Connection refused"),
        ):
            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://test"
            ) as client:
                response = await client.get(DASHBOARD_URL, headers=ADMIN_HEADERS)
    finally:
        app.dependency_overrides.pop(get_db, None)

    assert response.status_code == 200
    data = response.json()
    assert "incidents_by_status" in data
    assert "recent_incidents_with_assignment" in data
    for item in data["recent_incidents_with_assignment"]:
        assert item.get("assignment") is None


@pytest.mark.asyncio
async def test_dashboard_each_recent_incident_has_required_fields():
    """
    Each item in recent_incidents_with_assignment must have the documented
    fields: id, title, category, status, priority, citizen_id, created_at, assignment.
    """
    fake_incidents = [_make_fake_incident("ACCEPTED")]
    mock_db = _make_mock_db(fake_incidents, total=1, status_rows=[])

    async def override_get_db():
        yield mock_db

    app.dependency_overrides[get_db] = override_get_db

    try:
        with patch(
            "app.routers.incidents.httpx.AsyncClient",
            side_effect=Exception("unavailable"),
        ):
            async with AsyncClient(
                transport=ASGITransport(app=app), base_url="http://test"
            ) as client:
                response = await client.get(DASHBOARD_URL, headers=ADMIN_HEADERS)
    finally:
        app.dependency_overrides.pop(get_db, None)

    assert response.status_code == 200
    items = response.json()["recent_incidents_with_assignment"]
    assert len(items) == 1
    item = items[0]
    for field in ("id", "title", "category", "status", "priority", "citizen_id", "created_at"):
        assert field in item, f"Missing field: {field}"
    assert "assignment" in item
