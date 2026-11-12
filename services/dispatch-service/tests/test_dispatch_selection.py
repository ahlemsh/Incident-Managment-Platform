from app.services.dispatch_service import _pick_technician


def test_pick_technician_returns_closest_matching_specialist() -> None:
    technicians = [
        {
            "user_id": "far",
            "specialization": "Voirie",
            "latitude": 48.9000,
            "longitude": 2.4000,
        },
        {
            "user_id": "wrong-specialization",
            "specialization": "Eau",
            "latitude": 48.8570,
            "longitude": 2.3530,
        },
        {
            "user_id": "near",
            "specialization": "Voirie",
            "latitude": 48.8570,
            "longitude": 2.3530,
        },
    ]

    selected = _pick_technician(technicians, "Voirie", 48.8566, 2.3522)

    assert selected is not None
    assert selected["user_id"] == "near"


def test_pick_technician_falls_back_when_coordinates_are_missing() -> None:
    technicians = [
        {"user_id": "first", "specialization": "Voirie"},
        {"user_id": "second", "specialization": "Voirie"},
    ]

    selected = _pick_technician(technicians, "Voirie", 48.8566, 2.3522)

    assert selected is not None
    assert selected["user_id"] == "first"
