"""
Technician profile routes — served by the Users service.

These routes were previously handled by the standalone technician-service (port 8007).
All data is now co-located in the users schema (users.technician_profiles), so no HTTP
calls to another service are needed; user data is fetched via a SQLAlchemy relationship.
"""
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.technician_profile import TechnicianProfile
from app.models.user import User
from app.repositories.technician_profile_repository import TechnicianProfileRepository
from app.schemas.technician import (
    TechnicianCreate,
    TechnicianRead,
    TechnicianUpdate,
    TechnicianWithUser,
    UserData,
)

router = APIRouter(prefix="/api/v1/technicians", tags=["technicians"])


# ── Helpers ────────────────────────────────────────────────────────────────


def _get_repo(db: AsyncSession = Depends(get_db)) -> TechnicianProfileRepository:
    return TechnicianProfileRepository(db)


def _user_id_from_request(request: Request) -> uuid.UUID:
    """Extract user_id from X-User-Id header injected by the API Gateway."""
    raw = request.headers.get("X-User-Id") or request.headers.get("x-user-id")
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="X-User-Id header manquant.",
        )
    try:
        return uuid.UUID(raw)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="X-User-Id invalide.",
        )


def _to_with_user(profile: TechnicianProfile) -> TechnicianWithUser:
    """Build a TechnicianWithUser response from a loaded profile (user relationship)."""
    user_data: UserData | None = None
    if profile.user is not None:
        u = profile.user
        user_data = UserData(
            email=u.email,
            first_name=u.first_name,
            last_name=u.last_name,
            phone=u.phone,
        )
    return TechnicianWithUser(
        id=profile.id,
        user_id=profile.user_id,
        specialization=profile.specialization,
        availability_status=profile.availability_status,  # type: ignore[arg-type]
        latitude=profile.latitude,
        longitude=profile.longitude,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
        user=user_data,
    )


async def _get_or_404(
    profile_id: uuid.UUID, repo: TechnicianProfileRepository
) -> TechnicianProfile:
    profile = await repo.get_by_id(profile_id)
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Technician profile {profile_id} not found.",
        )
    return profile


# ── Endpoints ──────────────────────────────────────────────────────────────


@router.get("/", response_model=list[TechnicianWithUser])
async def list_technicians(
    skip: int = 0,
    limit: int = 100,
    availability_status: Optional[str] = None,
    repo: TechnicianProfileRepository = Depends(_get_repo),
) -> list[TechnicianWithUser]:
    """List all technician profiles, enriched with user account data.
    Optional filter: ?availability_status=available|busy|offline
    """
    profiles = await repo.get_all(skip=skip, limit=limit, availability_status=availability_status)
    return [_to_with_user(p) for p in profiles]


@router.get("/me", response_model=TechnicianRead)
async def get_my_profile(
    request: Request,
    repo: TechnicianProfileRepository = Depends(_get_repo),
) -> TechnicianRead:
    """Get the technician profile of the currently authenticated technician."""
    user_id = _user_id_from_request(request)
    profile = await repo.get_by_user_id(user_id)
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No technician profile found for user {user_id}.",
        )
    return TechnicianRead.model_validate(profile)


@router.patch("/me/location", response_model=TechnicianRead)
async def update_my_location(
    data: TechnicianUpdate,
    request: Request,
    repo: TechnicianProfileRepository = Depends(_get_repo),
) -> TechnicianRead:
    """Update the authenticated technician's location and/or availability status."""
    user_id = _user_id_from_request(request)
    profile = await repo.get_by_user_id(user_id)
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No technician profile found for user {user_id}.",
        )
    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        # Enum values: unwrap to str
        setattr(profile, field, value.value if hasattr(value, "value") else value)
    profile = await repo.update(profile)
    return TechnicianRead.model_validate(profile)


@router.get("/{technician_id}", response_model=TechnicianRead)
async def get_technician(
    technician_id: uuid.UUID,
    repo: TechnicianProfileRepository = Depends(_get_repo),
) -> TechnicianRead:
    profile = await _get_or_404(technician_id, repo)
    return TechnicianRead.model_validate(profile)


@router.post("/", response_model=TechnicianRead, status_code=status.HTTP_201_CREATED)
async def create_technician(
    data: TechnicianCreate,
    repo: TechnicianProfileRepository = Depends(_get_repo),
) -> TechnicianRead:
    """Create a technician profile. Typically called internally after admin creates a user."""
    existing = await repo.get_by_user_id(data.user_id)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Technician profile already exists for user {data.user_id}.",
        )
    profile = TechnicianProfile(
        user_id=data.user_id,
        specialization=data.specialization.value if data.specialization else None,
        availability_status=data.availability_status.value,
        latitude=data.latitude,
        longitude=data.longitude,
    )
    profile = await repo.create(profile)
    return TechnicianRead.model_validate(profile)


@router.patch("/by-user/{user_id}", response_model=TechnicianRead)
async def update_technician_by_user_id(
    user_id: uuid.UUID,
    data: TechnicianUpdate,
    repo: TechnicianProfileRepository = Depends(_get_repo),
) -> TechnicianRead:
    """Update a technician profile by user_id (internal use by dispatch-service)."""
    profile = await repo.get_by_user_id(user_id)
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Technician profile not found for user {user_id}.",
        )
    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(profile, field, value.value if hasattr(value, "value") else value)
    profile = await repo.update(profile)
    return TechnicianRead.model_validate(profile)


@router.patch("/{technician_id}", response_model=TechnicianRead)
async def update_technician(
    technician_id: uuid.UUID,
    data: TechnicianUpdate,
    repo: TechnicianProfileRepository = Depends(_get_repo),
) -> TechnicianRead:
    """Update a technician profile (admin use)."""
    profile = await _get_or_404(technician_id, repo)
    update_data = data.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(profile, field, value.value if hasattr(value, "value") else value)
    profile = await repo.update(profile)
    return TechnicianRead.model_validate(profile)
