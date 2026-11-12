import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.notification import Notification


class NotificationRepository:
    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    async def get_all(self, skip: int = 0, limit: int = 100) -> list[Notification]:
        result = await self.session.execute(
            select(Notification).offset(skip).limit(limit)
        )
        return list(result.scalars().all())

    async def get_by_id(self, notification_id: uuid.UUID) -> Notification | None:
        result = await self.session.execute(
            select(Notification).where(Notification.id == notification_id)
        )
        return result.scalar_one_or_none()

    async def get_by_user_id(self, user_id: uuid.UUID) -> list[Notification]:
        result = await self.session.execute(
            select(Notification).where(Notification.user_id == user_id)
        )
        return list(result.scalars().all())

    async def create(self, notification: Notification) -> Notification:
        self.session.add(notification)
        await self.session.flush()
        await self.session.refresh(notification)
        return notification

    async def mark_as_read(self, notification_id: uuid.UUID) -> Notification | None:
        notif = await self.get_by_id(notification_id)
        if notif:
            notif.status = "read"
            await self.session.flush()
        return notif

    async def mark_all_read(self, user_id: uuid.UUID) -> int:
        from sqlalchemy import update
        result = await self.session.execute(
            update(Notification)
            .where(Notification.user_id == user_id)
            .where(Notification.status != "read")
            .values(status="read")
        )
        await self.session.flush()
        return result.rowcount

    async def delete(self, notification: Notification) -> None:
        await self.session.delete(notification)
        await self.session.flush()

    async def get_unread_by_user_id(self, user_id: uuid.UUID) -> list[Notification]:
        result = await self.session.execute(
            select(Notification)
            .where(Notification.user_id == user_id)
            .where(Notification.status != "read")
        )
        return list(result.scalars().all())
