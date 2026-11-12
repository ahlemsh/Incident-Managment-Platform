"""
Priority scoring tests for the incident-service.

Tests exercise _compute_priority and _priority_label directly, without
hitting a database.  The DB session is mocked so nearby-incident queries
return controlled results.

Rules (from the specification):
  base score : fire 80, public_safety 70, electricity 60, water_leak 50,
               road_damage 40, garbage 30, other 20 (unknown -> 20)
  urgency    : min(nearby_same_category_within_500m_last_24h * 5, 20)
  label      : >=80 critical, >=60 high, >=40 medium, otherwise low
"""
import math
import uuid
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from app.models.incident import Incident
from app.services.incident_service import (
    BASE_SCORES,
    _compute_priority,
    _priority_label,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _make_incident(
    category: str,
    latitude: float = 48.8566,
    longitude: float = 2.3522,
) -> Incident:
    """Return an in-memory Incident (no DB)."""
    now = datetime.now(timezone.utc)
    inc = Incident(
        id=uuid.uuid4(),
        citizen_id=uuid.uuid4(),
        title="Test",
        description="Test",
        category=category,
        latitude=latitude,
        longitude=longitude,
        status="CREATED",
        priority="low",
        version=0,
    )
    inc.created_at = now
    inc.updated_at = now
    return inc


def _make_nearby(
    category: str,
    lat: float,
    lon: float,
    offset_m: float = 100.0,
) -> Incident:
    """Return a nearby incident ~offset_m metres north (simple lat offset)."""
    # The offset must be converted to DEGREES (radians would give ~1 m).
    lat_delta = math.degrees(offset_m / 6_371_000.0)
    now = datetime.now(timezone.utc) - timedelta(hours=1)
    inc = Incident(
        id=uuid.uuid4(),
        citizen_id=uuid.uuid4(),
        title="Nearby",
        description="Nearby",
        category=category,
        latitude=lat + lat_delta,
        longitude=lon,
        status="CREATED",
        priority="low",
        version=0,
    )
    inc.created_at = now
    inc.updated_at = now
    return inc


def _mock_session_with_nearby(
    incident: Incident,
    nearby_incidents: list[Incident],
) -> MagicMock:
    """
    Return a mock AsyncSession whose execute() returns nearby_incidents
    (already filtered to within 500 m and last 24 h).
    """
    mock_result = MagicMock()
    mock_result.scalars.return_value.all.return_value = nearby_incidents

    session = MagicMock()
    session.execute = AsyncMock(return_value=mock_result)
    return session


# ---------------------------------------------------------------------------
# _priority_label
# ---------------------------------------------------------------------------


def test_priority_label_critical():
    assert _priority_label(80.0) == "critical"
    assert _priority_label(100.0) == "critical"


def test_priority_label_high():
    assert _priority_label(60.0) == "high"
    assert _priority_label(79.9) == "high"


def test_priority_label_medium():
    assert _priority_label(40.0) == "medium"
    assert _priority_label(59.9) == "medium"


def test_priority_label_low():
    assert _priority_label(39.9) == "low"
    assert _priority_label(0.0) == "low"


# ---------------------------------------------------------------------------
# Base scores from the specification
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "category, expected_base, expected_label",
    [
        ("fire", 80.0, "critical"),
        ("public_safety", 70.0, "high"),
        ("electricity", 60.0, "high"),
        ("water_leak", 50.0, "medium"),
        ("road_damage", 40.0, "medium"),
        ("garbage", 30.0, "low"),
        ("other", 20.0, "low"),
    ],
)
@pytest.mark.asyncio
async def test_base_score_matches_specification(category, expected_base, expected_label):
    inc = _make_incident(category)
    session = _mock_session_with_nearby(inc, [])

    score, base_score, urgency_bonus, nearby_count = await _compute_priority(
        session, inc
    )

    assert base_score == expected_base
    assert urgency_bonus == 0.0
    assert nearby_count == 0
    assert score == expected_base
    assert _priority_label(score) == expected_label


# ---------------------------------------------------------------------------
# Categories kept for compatibility with the rest of the project
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_safety_category_high_score():
    """
    'safety' has base_score 90 → total score ≥ 80 without any nearby incidents
    → priority is 'critical'.
    """
    inc = _make_incident("safety")
    session = _mock_session_with_nearby(inc, [])

    score, base_score, urgency_bonus, nearby_count = await _compute_priority(
        session, inc
    )

    assert base_score == BASE_SCORES["safety"]
    assert nearby_count == 0
    assert urgency_bonus == 0.0
    assert score >= 80.0
    assert _priority_label(score) == "critical"


@pytest.mark.asyncio
async def test_fire_category_yields_critical_priority():
    """'fire' base_score is 80 → maps to 'critical'."""
    inc = _make_incident("fire")
    session = _mock_session_with_nearby(inc, [])

    score, base_score, *_ = await _compute_priority(session, inc)

    assert base_score == BASE_SCORES["fire"]
    assert _priority_label(score) == "critical"


# ---------------------------------------------------------------------------
# 'other' and unknown categories
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_other_category_low_score():
    """
    'other' has base_score 20 with no nearby incidents → score 20 → priority 'low'.
    """
    inc = _make_incident("other")
    session = _mock_session_with_nearby(inc, [])

    score, base_score, urgency_bonus, nearby_count = await _compute_priority(
        session, inc
    )

    assert base_score == 20.0
    assert nearby_count == 0
    assert score == 20.0
    assert _priority_label(score) == "low"


@pytest.mark.asyncio
async def test_unknown_category_uses_default_score():
    """Categories not in BASE_SCORES fall back to the default (20.0, like 'other')."""
    inc = _make_incident("unicorn_issue")
    session = _mock_session_with_nearby(inc, [])

    score, base_score, urgency_bonus, nearby_count = await _compute_priority(
        session, inc
    )

    assert base_score == 20.0  # _DEFAULT_BASE_SCORE
    assert _priority_label(score) == "low"


# ---------------------------------------------------------------------------
# Urgency bonus: min(count * 5, 20)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_urgency_bonus_two_nearby():
    """2 nearby incidents → urgency_bonus = 2 * 5 = 10 (below the cap)."""
    inc = _make_incident("garbage")
    nearby = [
        _make_nearby("garbage", inc.latitude, inc.longitude, offset_m=50.0 * (i + 1))
        for i in range(2)
    ]
    session = _mock_session_with_nearby(inc, nearby)

    score, base_score, urgency_bonus, nearby_count = await _compute_priority(
        session, inc
    )

    assert nearby_count == 2
    assert urgency_bonus == 10.0
    assert score == 40.0  # 30 + 10
    assert _priority_label(score) == "medium"


@pytest.mark.asyncio
async def test_urgency_bonus_nearby():
    """
    5 nearby incidents → urgency_bonus = min(5*5, 20) = 20 (capped).
    """
    inc = _make_incident("garbage")
    nearby = [
        _make_nearby("garbage", inc.latitude, inc.longitude, offset_m=50.0 * (i + 1))
        for i in range(5)
    ]
    session = _mock_session_with_nearby(inc, nearby)

    score, base_score, urgency_bonus, nearby_count = await _compute_priority(
        session, inc
    )

    assert nearby_count == 5
    assert urgency_bonus == 20.0  # min(5 * 5.0, 20.0)
    assert score == base_score + urgency_bonus
    assert score == 50.0  # 30 + 20
    assert _priority_label(score) == "medium"


@pytest.mark.asyncio
async def test_urgency_bonus_capped_at_20():
    """
    More than 4 nearby incidents → urgency_bonus is capped at 20.
    """
    inc = _make_incident("road_damage")
    nearby = [
        _make_nearby("road_damage", inc.latitude, inc.longitude, offset_m=10.0 * (i + 1))
        for i in range(10)  # 10 nearby incidents
    ]
    session = _mock_session_with_nearby(inc, nearby)

    score, base_score, urgency_bonus, nearby_count = await _compute_priority(
        session, inc
    )

    assert nearby_count == 10
    assert urgency_bonus == 20.0  # capped
    assert score == base_score + 20.0
    assert score == 60.0  # 40 + 20
    assert _priority_label(score) == "high"


@pytest.mark.asyncio
async def test_urgency_ignores_incidents_beyond_500m():
    """
    The session mock returns every candidate; _find_nearby must drop the ones
    farther than 500 m with the exact Haversine check.
    """
    inc = _make_incident("garbage")
    close = _make_nearby("garbage", inc.latitude, inc.longitude, offset_m=200.0)
    far = _make_nearby("garbage", inc.latitude, inc.longitude, offset_m=800.0)
    session = _mock_session_with_nearby(inc, [close, far])

    _, _, urgency_bonus, nearby_count = await _compute_priority(session, inc)

    assert nearby_count == 1
    assert urgency_bonus == 5.0


# ---------------------------------------------------------------------------
# test: incident itself is excluded from nearby count
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_incident_not_counted_as_its_own_nearby():
    """
    The session mock filters using Incident.id != incident.id already in the
    SQL WHERE clause. Here we verify _compute_priority does not double-count.
    """
    inc = _make_incident("water_leak")
    # Simulate that the DB correctly excluded inc itself (empty list returned)
    session = _mock_session_with_nearby(inc, [])

    _, _, _, nearby_count = await _compute_priority(session, inc)
    assert nearby_count == 0


# ---------------------------------------------------------------------------
# Integration: scoring label matches full create_incident flow (mocked)
# ---------------------------------------------------------------------------


@pytest.mark.asyncio
async def test_create_incident_sets_correct_priority_label():
    """
    End-to-end (service layer, no DB): creating an 'electricity' incident
    with no nearby ones should yield priority 'high' (base=60, bonus=0).
    """
    from app.repositories.incident_repository import IncidentRepository
    from app.schemas.incident import IncidentCreate
    from app.services.incident_service import IncidentService

    inc_id = uuid.uuid4()
    citizen_id = uuid.uuid4()
    now = datetime.now(timezone.utc)

    created_incident = Incident(
        id=inc_id,
        citizen_id=citizen_id,
        title="Electricity fault",
        description="Power outage",
        category="electricity",
        latitude=48.8566,
        longitude=2.3522,
        status="CREATED",
        priority="low",
        version=0,
    )
    created_incident.created_at = now
    created_incident.updated_at = now

    session = MagicMock()
    session.add = MagicMock()
    session.flush = AsyncMock()
    session.refresh = AsyncMock()

    # nearby query returns empty list
    nearby_result = MagicMock()
    nearby_result.scalars.return_value.all.return_value = []
    session.execute = AsyncMock(return_value=nearby_result)

    repo = MagicMock(spec=IncidentRepository)
    repo.session = session

    async def _create(inc):
        inc.id = inc_id
        inc.created_at = now
        inc.updated_at = now
        return inc

    async def _update(inc):
        return inc

    repo.create = AsyncMock(side_effect=_create)
    repo.update = AsyncMock(side_effect=_update)

    service = IncidentService(repo)

    with patch("app.services.incident_service.publish_event", new_callable=AsyncMock):
        result = await service.create_incident(
            IncidentCreate(
                citizen_id=citizen_id,
                title="Electricity fault",
                description="Power outage",
                category="electricity",
                latitude=48.8566,
                longitude=2.3522,
            )
        )

    assert result.status == "SCORED"
    assert result.priority == "high"  # base_score=60 → high
    assert result.version == 1