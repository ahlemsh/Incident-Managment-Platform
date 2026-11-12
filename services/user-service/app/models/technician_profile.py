import uuid
from datetime import datetime

from sqlalchemy import DateTime, Float, ForeignKey, String, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class TechnicianProfile(Base):
    """Technician-specific profile data, co-located in the users schema.

    Merged from the former technician-service (technicians.technicians table).
    Linked to users.users via a real FK (ON DELETE CASCADE).
    """

    __tablename__ = "technician_profiles"
    __table_args__ = {"schema": "users"}

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    specialization: Mapped[str | None] = mapped_column(String(100), nullable=True)
    availability_status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="available"
    )
    # availability_status: available | busy | offline
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    # Relationship back to User (lazy loaded — avoids N+1 in list endpoint)
    user: Mapped["User"] = relationship(  # type: ignore[name-defined]
        "User", foreign_keys=[user_id], lazy="selectin"
    )

    def __repr__(self) -> str:
        return (
            f"<TechnicianProfile id={self.id} user_id={self.user_id} "
            f"status={self.availability_status}>"
        )
