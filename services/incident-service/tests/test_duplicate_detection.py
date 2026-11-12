"""Duplicate detection tests (no database: the session is mocked)."""
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

from app.repositories.incident_repository import IncidentRepository
from app.schemas.incident import IncidentCreate
from app.services.incident_service import (
    IncidentService,
    _bbox_deltas_deg,
    _find_duplicate,
)
from tests.test_priority_scoring import _make_incident, _mock_session_with_nearby

LAT, LON = 48.8566, 2.3522


def _make_nearby(category: str, lat: float, lon: float, offset_m: float):
    """Incident `offset_m` metres north of (lat, lon), created just now."""
    inc = _make_incident(category, lat + offset_m / 111_195.0, lon)
    inc.title = "Nearby"
    inc.created_at = datetime.now(timezone.utc)
    return inc


def test_close_incident_is_a_duplicate():
    inc = _make_incident("garbage", LAT, LON)
    original = _make_nearby("garbage", LAT, LON, offset_m=50.0)
    assert _find_duplicate(inc, [original]) is original


def test_incident_at_400m_is_a_duplicate():
    # The rule is 500 m, so 400 m still counts
    inc = _make_incident("garbage", LAT, LON)
    original = _make_nearby("garbage", LAT, LON, offset_m=400.0)
    assert _find_duplicate(inc, [original]) is original


def test_far_incident_is_not_a_duplicate():
    inc = _make_incident("garbage", LAT, LON)
    far = _make_nearby("garbage", LAT, LON, offset_m=700.0)
    assert _find_duplicate(inc, [far]) is None


def test_incident_older_than_two_hours_is_not_a_duplicate():
    inc = _make_incident("garbage", LAT, LON)
    old = _make_nearby("garbage", LAT, LON, offset_m=50.0)
    old.created_at = datetime.now(timezone.utc) - timedelta(hours=3)
    assert _find_duplicate(inc, [old]) is None


def test_closest_incident_is_chosen():
    inc = _make_incident("garbage", LAT, LON)
    a = _make_nearby("garbage", LAT, LON, offset_m=80.0)
    b = _make_nearby("garbage", LAT, LON, offset_m=20.0)
    assert _find_duplicate(inc, [a, b]) is b


def test_resolved_incident_is_not_a_duplicate():
    inc = _make_incident("garbage", LAT, LON)
    resolved = _make_nearby("garbage", LAT, LON, offset_m=20.0)
    resolved.status = "RESOLVED"
    assert _find_duplicate(inc, [resolved]) is None


def test_no_coordinates_never_a_duplicate():
    inc = _make_incident("garbage", LAT, LON)
    inc.latitude = None
    original = _make_nearby("garbage", LAT, LON, offset_m=20.0)
    assert _find_duplicate(inc, [original]) is None


def test_bbox_is_expressed_in_degrees():
    # 500 m is about 0.0045 degrees of latitude. A radians/degrees mix-up gives
    # 0.0000785 and shrinks the search area to about 9 m.
    lat_delta, lon_delta = _bbox_deltas_deg(LAT, 500.0)
    assert 0.0044 < lat_delta < 0.0046
    assert lon_delta > lat_delta  # longitude degrees get shorter away from the equator


async def _create(offset_m):
    now = datetime.now(timezone.utc)
    session = MagicMock()
    session.add = MagicMock()
    session.flush = AsyncMock()
    session.refresh = AsyncMock()

    repo = MagicMock(spec=IncidentRepository)
    repo.session = session

    async def _repo_create(inc):
        inc.id = uuid.uuid4()
        inc.created_at = now
        inc.updated_at = now
        return inc

    repo.create = AsyncMock(side_effect=_repo_create)

    original = _make_nearby("garbage", LAT, LON, offset_m=offset_m)
    original.priority = "medium"
    session.execute = _mock_session_with_nearby(None, [original]).execute

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock) as publish:
        result = await IncidentService(repo).create_incident(
            IncidentCreate(
                citizen_id=uuid.uuid4(),
                title="Poubelle",
                description="Poubelle pleine",
                category="garbage",
                latitude=LAT,
                longitude=LON,
            )
        )
    return result, original, publish, session


async def test_duplicate_is_cancelled_and_not_dispatched():
    result, original, publish, session = await _create(offset_m=50.0)

    assert result.duplicate_of_id == original.id
    assert result.status == "CANCELLED"
    assert result.priority == "medium"
    assert result.version == 1
    publish.assert_not_awaited()
    session.add.assert_not_called()


async def test_non_duplicate_goes_through_scoring():
    result, _, publish, _ = await _create(offset_m=700.0)

    assert result.duplicate_of_id is None
    assert result.status == "SCORED"
    publish.assert_awaited_once()