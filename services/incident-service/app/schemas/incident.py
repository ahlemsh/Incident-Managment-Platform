import uuid
from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class IncidentStatus(str, Enum):
    CREATED = "CREATED"
    SCORED = "SCORED"
    DISPATCHED = "DISPATCHED"
    ACCEPTED = "ACCEPTED"
    RESOLVED = "RESOLVED"
    CANCELLED = "CANCELLED"


class IncidentPriority(str, Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"

    @classmethod
    def _missing_(cls, value: object) -> "IncidentPriority | None":
        if isinstance(value, str):
            normalized = value.lower()
            for priority in cls:
                if priority.value == normalized:
                    return priority
        return None


class IncidentBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    description: str = Field(..., min_length=1)
    category: str = Field(..., max_length=100)
    latitude: float | None = None
    longitude: float | None = None
    address: str | None = None
    photo_url: str | None = None


class IncidentCreate(IncidentBase):
    citizen_id: uuid.UUID | None = None  # set by the api-gateway from X-User-Id header
    latitude: float
    longitude: float


class IncidentUpdate(BaseModel):
    title: str | None = Field(None, max_length=255)
    description: str | None = None
    category: str | None = None
    status: IncidentStatus | None = None
    priority: IncidentPriority | None = None
    latitude: float | None = None
    longitude: float | None = None
    address: str | None = None
    photo_url: str | None = None
    expected_version: int | None = None  # for optimistic locking on status transitions


class IncidentRead(IncidentBase):
    id: uuid.UUID
    citizen_id: uuid.UUID
    status: str  # keep as str so CREATED/SCORED/etc. pass through without enum conversion issues
    priority: IncidentPriority
    assigned_technician_id: uuid.UUID | None = None
    duplicate_of_id: uuid.UUID | None = None
    version: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
