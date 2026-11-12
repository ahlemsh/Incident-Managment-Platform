"""Tests for the POST /{incident_id}/photo endpoint."""
import io
import uuid
from datetime import datetime
from unittest.mock import AsyncMock, patch

import pytest

from app.schemas.incident import IncidentRead, IncidentStatus, IncidentPriority


# ── helpers ────────────────────────────────────────────────────────────────────

CITIZEN_ID = uuid.uuid4()
INCIDENT_ID = uuid.uuid4()
USER_ID = str(CITIZEN_ID)

FAKE_INCIDENT = IncidentRead(
    id=INCIDENT_ID,
    citizen_id=CITIZEN_ID,
    title="Test incident",
    description="Some description",
    category="Voirie",
    latitude=48.8566,
    longitude=2.3522,
    address="Paris",
    photo_url=None,
    status=IncidentStatus.CREATED,
    priority=IncidentPriority.low,
    version=0,
    created_at=datetime(2024, 1, 1),
    updated_at=datetime(2024, 1, 1),
)

FAKE_INCIDENT_WITH_PHOTO = FAKE_INCIDENT.model_copy(
    update={"photo_url": "https://example.com/photo.jpg"}
)

URL = f"/api/v1/incidents/{INCIDENT_ID}/photo"
HEADERS = {"X-User-Id": USER_ID, "X-User-Role": "citizen"}


def _small_jpeg() -> bytes:
    """Minimal 1×1 JPEG-like bytes (enough to pass size check; MIME is forced via header)."""
    return b"\xff\xd8\xff\xe0" + b"\x00" * 10


# ── test cases ─────────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_upload_photo_unauthorized(client):
    """A citizen who does not own the incident receives 403."""
    other_user_id = str(uuid.uuid4())
    headers = {"X-User-Id": other_user_id, "X-User-Role": "citizen"}

    with (
        patch(
            "app.routers.photos.IncidentService.get_incident",
            new_callable=AsyncMock,
            return_value=FAKE_INCIDENT,
        ),
    ):
        response = await client.post(
            URL,
            files={"photo": ("test.jpg", _small_jpeg(), "image/jpeg")},
            headers=headers,
        )

    assert response.status_code == 403, response.text


@pytest.mark.asyncio
async def test_upload_photo_oversized_file(client):
    """Files larger than 5 MB are rejected with HTTP 400.

    Auth check now fires before the file is read, so get_incident must be
    mocked to let the authorized owner reach the size validation.
    """
    oversized = b"\x00" * (5 * 1024 * 1024 + 1)

    with patch(
        "app.routers.photos.IncidentService.get_incident",
        new_callable=AsyncMock,
        return_value=FAKE_INCIDENT,
    ):
        response = await client.post(
            URL,
            files={"photo": ("big.jpg", io.BytesIO(oversized), "image/jpeg")},
            headers=HEADERS,
        )

    assert response.status_code == 400
    assert "5 MB" in response.json()["detail"]


@pytest.mark.asyncio
async def test_upload_photo_happy_path(client):
    """Owner can upload a valid photo; storage helper is mocked to return a URL."""
    with (
        patch(
            "app.routers.photos.IncidentService.get_incident",
            new_callable=AsyncMock,
            return_value=FAKE_INCIDENT,
        ),
        patch(
            "app.routers.photos.upload_incident_photo",
            new_callable=AsyncMock,
            return_value="https://example.com/photo.jpg",
        ),
        patch(
            "app.routers.photos.IncidentService.update_incident",
            new_callable=AsyncMock,
            return_value=FAKE_INCIDENT_WITH_PHOTO,
        ),
    ):
        response = await client.post(
            URL,
            files={"photo": ("test.jpg", _small_jpeg(), "image/jpeg")},
            headers=HEADERS,
        )

    assert response.status_code == 200, response.text
    data = response.json()
    assert data["photo_url"] == "https://example.com/photo.jpg"


@pytest.mark.asyncio
async def test_upload_photo_unsupported_type(client):
    """Files with an unsupported content type are rejected with HTTP 400 before any DB call."""
    # Content-type check fires first; no get_incident mock needed.
    response = await client.post(
        URL,
        files={"photo": ("doc.pdf", b"%PDF-1.4", "application/pdf")},
        headers=HEADERS,
    )

    assert response.status_code == 400
    assert "Unsupported file type" in response.json()["detail"]


@pytest.mark.asyncio
async def test_upload_photo_storage_failure_returns_502(client):
    """Storage failure is surfaced as HTTP 502; the endpoint does not swallow it."""
    with (
        patch(
            "app.routers.photos.IncidentService.get_incident",
            new_callable=AsyncMock,
            return_value=FAKE_INCIDENT,
        ),
        patch(
            "app.routers.photos.upload_incident_photo",
            new_callable=AsyncMock,
            side_effect=RuntimeError("Supabase unavailable"),
        ),
    ):
        response = await client.post(
            URL,
            files={"photo": ("test.jpg", _small_jpeg(), "image/jpeg")},
            headers=HEADERS,
        )

    assert response.status_code == 502
    assert "storage" in response.json()["detail"].lower()


@pytest.mark.asyncio
async def test_upload_photo_admin_can_upload_for_any_incident(client):
    """An admin role can upload a photo for any incident, not just their own."""
    admin_headers = {"X-User-Id": str(uuid.uuid4()), "X-User-Role": "admin"}

    with (
        patch(
            "app.routers.photos.IncidentService.get_incident",
            new_callable=AsyncMock,
            return_value=FAKE_INCIDENT,
        ),
        patch(
            "app.routers.photos.upload_incident_photo",
            new_callable=AsyncMock,
            return_value="https://example.com/photo.jpg",
        ),
        patch(
            "app.routers.photos.IncidentService.update_incident",
            new_callable=AsyncMock,
            return_value=FAKE_INCIDENT_WITH_PHOTO,
        ),
    ):
        response = await client.post(
            URL,
            files={"photo": ("test.jpg", _small_jpeg(), "image/jpeg")},
            headers=admin_headers,
        )

    assert response.status_code == 200, response.text
