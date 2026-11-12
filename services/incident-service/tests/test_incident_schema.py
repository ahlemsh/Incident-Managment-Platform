import uuid
from datetime import datetime, timezone

from app.schemas.incident import IncidentRead


def test_incident_read_normalizes_legacy_uppercase_priority() -> None:
    now = datetime.now(timezone.utc)
    incident = IncidentRead.model_validate(
        {
            "id": uuid.uuid4(),
            "citizen_id": uuid.uuid4(),
            "title": "Street light out",
            "description": "The street light is not working",
            "category": "infrastructure",
            "status": "CREATED",
            "priority": "HIGH",
            "version": 0,
            "created_at": now,
            "updated_at": now,
        }
    )

    assert incident.priority.value == "high"
