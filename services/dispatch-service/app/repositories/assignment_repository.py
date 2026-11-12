import uuid
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.assignment import Assignment


class AssignmentRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_all(self, skip: int = 0, limit: int = 100) -> List[Assignment]:
        result = await self.session.execute(
            select(Assignment).offset(skip).limit(limit)
        )
        return list(result.scalars().all())

    async def get_by_id(self, assignment_id: uuid.UUID) -> Optional[Assignment]:
        result = await self.session.execute(
            select(Assignment).where(Assignment.id == assignment_id)
        )
        return result.scalar_one_or_none()

    async def get_by_incident_id(self, incident_id: uuid.UUID) -> List[Assignment]:
        result = await self.session.execute(
            select(Assignment).where(Assignment.incident_id == incident_id)
        )
        return list(result.scalars().all())

    async def get_by_incident_ids(self, incident_ids: List[uuid.UUID]) -> List[Assignment]:
        """Bulk fetch assignments for multiple incident IDs (dashboard support)."""
        if not incident_ids:
            return []
        result = await self.session.execute(
            select(Assignment).where(Assignment.incident_id.in_(incident_ids))
        )
        return list(result.scalars().all())

    async def get_pending_by_incident(self, incident_id: uuid.UUID) -> Optional[Assignment]:
        result = await self.session.execute(
            select(Assignment)
            .where(Assignment.incident_id == incident_id)
            .where(Assignment.status == "pending")
        )
        return result.scalar_one_or_none()

    async def get_by_technician_id(
        self,
        technician_id: uuid.UUID,
        status: Optional[str] = None,
    ) -> List[Assignment]:
        """Return assignments for a given technician, optionally filtered by status."""
        stmt = select(Assignment).where(Assignment.technician_id == technician_id)
        if status is not None:
            stmt = stmt.where(Assignment.status == status)
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def create(self, assignment: Assignment) -> Assignment:
        self.session.add(assignment)
        await self.session.flush()
        await self.session.refresh(assignment)
        return assignment

    async def update(self, assignment: Assignment) -> Assignment:
        await self.session.flush()
        await self.session.refresh(assignment)
        return assignment
