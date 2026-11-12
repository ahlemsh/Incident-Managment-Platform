import uuid
from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel


class AssignmentStatus(str, Enum):
    pending = "pending"
    accepted = "accepted"
    in_progress = "in_progress"
    completed = "completed"
    cancelled = "cancelled"
    refused = "refused"


class AssignmentCreate(BaseModel):
    incident_id: uuid.UUID
    technician_id: uuid.UUID
    citizen_id: Optional[uuid.UUID] = None


class AssignmentUpdate(BaseModel):
    status: Optional[AssignmentStatus] = None
    completed_at: Optional[datetime] = None
    accepted_at: Optional[datetime] = None


class AssignmentRead(BaseModel):
    id: uuid.UUID
    incident_id: uuid.UUID
    technician_id: uuid.UUID
    citizen_id: Optional[uuid.UUID] = None
    status: AssignmentStatus
    assigned_at: datetime
    accepted_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    escalated_at: Optional[datetime] = None
    escalation_count: int = 0

    model_config = {"from_attributes": True}
