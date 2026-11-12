import uuid

from fastapi import APIRouter, Depends, File, Header, HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.repositories.incident_repository import IncidentRepository
from app.schemas.incident import IncidentRead, IncidentUpdate
from app.services.incident_service import IncidentService
from app.services.storage import upload_incident_photo

router = APIRouter(prefix="/api/v1/incidents", tags=["photos"])

ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_SIZE = 5 * 1024 * 1024  # 5 MB


def get_service(db: AsyncSession = Depends(get_db)) -> IncidentService:
    return IncidentService(IncidentRepository(db))


@router.post("/{incident_id}/photo", response_model=IncidentRead)
async def upload_photo(
    incident_id: uuid.UUID,
    photo: UploadFile = File(...),
    x_user_id: str = Header(..., alias="X-User-Id"),
    x_user_role: str = Header("", alias="X-User-Role"),
    service: IncidentService = Depends(get_service),
):
    # Validate content type before any I/O
    if photo.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type: {photo.content_type}. Allowed: jpeg, png, webp.",
        )

    # Fetch incident and check authorization before reading the file body
    # so unauthorized callers are rejected without paying the I/O cost.
    incident = await service.get_incident(incident_id)
    if x_user_role != "admin" and str(incident.citizen_id) != x_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to upload a photo for this incident.",
        )

    file_bytes = await photo.read()

    # Validate file size
    if len(file_bytes) > MAX_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File too large. Maximum size is 5 MB.",
        )

    # Derive extension from content_type
    ext_map = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
    ext = ext_map[photo.content_type]

    try:
        public_url = await upload_incident_photo(
            str(incident_id), file_bytes, photo.content_type, ext
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Photo storage failed. The incident was created but the photo could not be saved.",
        ) from exc

    updated = await service.update_incident(
        incident_id, IncidentUpdate(photo_url=public_url)
    )
    return updated
