import uuid
from datetime import datetime
from enum import Enum

from pydantic import BaseModel


class AvailabilityStatus(str, Enum):
    available = "available"
    busy = "busy"
    offline = "offline"


class Specialization(str, Enum):
    """Matches the incident categories used in the frontend."""

    voirie = "Voirie"
    eclairage_public = "Éclairage public"
    dechets = "Déchets"
    espaces_verts = "Espaces verts"
    eau = "Eau"
    bruit = "Bruit"
    securite = "Sécurité"
    autre = "Autre"


class TechnicianBase(BaseModel):
    user_id: uuid.UUID
    specialization: Specialization | None = None
    availability_status: AvailabilityStatus = AvailabilityStatus.available
    latitude: float | None = None
    longitude: float | None = None


class TechnicianCreate(TechnicianBase):
    pass


class TechnicianUpdate(BaseModel):
    specialization: Specialization | None = None
    availability_status: AvailabilityStatus | None = None
    latitude: float | None = None
    longitude: float | None = None


class TechnicianRead(TechnicianBase):
    id: uuid.UUID
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


# ── Enriched response with co-located user data ────────────────────────────


class UserData(BaseModel):
    """Minimal user info returned alongside technician profile."""

    email: str
    first_name: str
    last_name: str
    phone: str | None = None


class TechnicianWithUser(TechnicianRead):
    """Technician profile enriched with user data (joined from users.users)."""

    user: UserData | None = None
