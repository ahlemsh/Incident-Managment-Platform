"""Site category labels must receive the base score of the specification."""
import pytest

from app.services.incident_service import _compute_priority, _score_category
from tests.test_priority_scoring import _make_incident, _mock_session_with_nearby


@pytest.mark.parametrize(
    "label, expected_base",
    [
        ("Voirie", 40.0),
        ("\u00c9clairage public", 60.0),
        ("D\u00e9chets", 30.0),
        ("Espaces verts", 20.0),
        ("Eau", 50.0),
        ("Bruit", 20.0),
        ("S\u00e9curit\u00e9", 70.0),
        ("Autre", 20.0),
    ],
)
@pytest.mark.asyncio
async def test_site_label_gets_specified_base_score(label, expected_base):
    inc = _make_incident(label)
    session = _mock_session_with_nearby(inc, [])

    _, base_score, _, _ = await _compute_priority(session, inc)

    assert base_score == expected_base


def test_category_matching_ignores_case_and_accents():
    assert _score_category("  \u00c9CLAIRAGE Public ") == "electricity"
    assert _score_category("fire") == "fire"
    assert _score_category(None) == ""