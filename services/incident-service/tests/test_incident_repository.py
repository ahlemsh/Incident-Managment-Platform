from unittest.mock import AsyncMock, MagicMock

import pytest

from app.models.incident import Incident
from app.repositories.incident_repository import IncidentRepository


@pytest.mark.asyncio
async def test_update_flushes_and_refreshes_incident():
    session = MagicMock()
    session.flush = AsyncMock()
    session.refresh = AsyncMock()
    incident = MagicMock(spec=Incident)

    updated = await IncidentRepository(session).update(incident)

    assert updated is incident
    session.flush.assert_awaited_once_with()
    session.refresh.assert_awaited_once_with(incident)
