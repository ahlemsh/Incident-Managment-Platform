import uuid
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.technician_profile import TechnicianProfile


class TechnicianProfileRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_all(
        self,
        skip: int = 0,
        limit: int = 100,
        availability_status: Optional[str] = None,
    ) -> list[TechnicianProfile]:
        query = select(TechnicianProfile)
        if availability_status:
            query = query.where(TechnicianProfile.availability_status == availability_status)
        query = query.offset(skip).limit(limit)
        result = await self.session.execute(query)
        return list(result.scalars().all())

    async def get_by_id(self, profile_id: uuid.UUID) -> TechnicianProfile | None:
        result = await self.session.execute(
            select(TechnicianProfile).where(TechnicianProfile.id == profile_id)
        )
        return result.scalar_one_or_none()

    async def get_by_user_id(self, user_id: uuid.UUID) -> TechnicianProfile | None:
        result = await self.session.execute(
            select(TechnicianProfile).where(TechnicianProfile.user_id == user_id)
        )
        return result.scalar_one_or_none()

    async def create(self, profile: TechnicianProfile) -> TechnicianProfile:
        self.session.add(profile)
        await self.session.flush()
        await self.session.refresh(profile)
        return profile

    async def update(self, profile: TechnicianProfile) -> TechnicianProfile:
        await self.session.flush()
        await self.session.refresh(profile)
        return profile
