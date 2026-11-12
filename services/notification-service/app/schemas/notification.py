import uuid
from datetime import datetime
from enum import Enum

from pydantic import BaseModel, Field


class NotificationChannel(str, Enum):
    in_app = "in_app"
    email = "email"
    sms = "sms"
    push = "push"


class NotificationStatus(str, Enum):
    pending = "pending"
    sent = "sent"
    failed = "failed"
    read = "read"


class NotificationCreate(BaseModel):
    user_id: uuid.UUID
    incident_id: uuid.UUID | None = None
    type: str = Field(..., max_length=50)
    title: str = Field(..., max_length=255)
    message: str
    channel: NotificationChannel = NotificationChannel.in_app


class NotificationRead(NotificationCreate):
    id: uuid.UUID
    status: NotificationStatus
    created_at: datetime
    sent_at: datetime | None

    model_config = {"from_attributes": True}
