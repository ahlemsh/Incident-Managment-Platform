import uuid
import httpx

from app.core.config import settings

BUCKET = "incident-photos"
_STORAGE_BASE = f"{settings.SUPABASE_URL}/storage/v1"
_HEADERS = {
    "Authorization": f"Bearer {settings.SUPABASE_SERVICE_KEY}",
    "apikey": settings.SUPABASE_SERVICE_KEY,
}


async def _ensure_bucket() -> None:
    """Create the public bucket if it doesn't exist yet."""
    async with httpx.AsyncClient(timeout=15.0) as client:
        # Check if bucket exists
        resp = await client.get(
            f"{_STORAGE_BASE}/bucket/{BUCKET}",
            headers=_HEADERS,
        )
        if resp.status_code == 200:
            return  # already exists

        # Create it
        await client.post(
            f"{_STORAGE_BASE}/bucket",
            headers={**_HEADERS, "Content-Type": "application/json"},
            json={"id": BUCKET, "name": BUCKET, "public": True},
        )


async def upload_incident_photo(
    incident_id: str,
    file_bytes: bytes,
    content_type: str,
    ext: str,
) -> str:
    """Upload photo to Supabase Storage using async httpx and return the public URL."""

    await _ensure_bucket()

    path = f"{incident_id}/{uuid.uuid4()}.{ext}"

    async with httpx.AsyncClient(timeout=httpx.Timeout(connect=10.0, read=90.0, write=90.0, pool=10.0)) as client:
        resp = await client.post(
            f"{_STORAGE_BASE}/object/{BUCKET}/{path}",
            headers={
                **_HEADERS,
                "Content-Type": content_type,
            },
            content=file_bytes,
        )
        if resp.status_code not in (200, 201):
            raise RuntimeError(
                f"Supabase upload failed: HTTP {resp.status_code} — {resp.text[:200]}"
            )

    public_url = f"{_STORAGE_BASE}/object/public/{BUCKET}/{path}"
    return public_url
