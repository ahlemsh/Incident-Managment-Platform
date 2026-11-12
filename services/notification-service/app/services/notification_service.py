import uuid

from fastapi import HTTPException, status

from app.models.notification import Notification
from app.repositories.notification_repository import NotificationRepository
from app.schemas.notification import NotificationCreate


class NotificationService:
    def __init__(self, repository: NotificationRepository) -> None:
        self.repository = repository

    async def list_notifications(self, skip: int = 0, limit: int = 100) -> list[Notification]:
        return await self.repository.get_all(skip=skip, limit=limit)

    async def get_notification(self, notification_id: uuid.UUID) -> Notification:
        n = await self.repository.get_by_id(notification_id)
        if not n:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Notification {notification_id} not found",
            )
        return n

    async def get_by_user(self, user_id: uuid.UUID, unread: bool = False) -> list[Notification]:
        if unread:
            return await self.repository.get_unread_by_user_id(user_id)
        return await self.repository.get_by_user_id(user_id)

    async def mark_as_read(self, notification_id: uuid.UUID) -> Notification:
        n = await self.repository.mark_as_read(notification_id)
        if not n:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Notification {notification_id} not found",
            )
        return n

    async def mark_all_read(self, user_id: uuid.UUID) -> dict:
        count = await self.repository.mark_all_read(user_id)
        return {"updated": count}

    async def delete_notification(self, notification_id: uuid.UUID) -> None:
        notification = await self.get_notification(notification_id)
        await self.repository.delete(notification)

    async def create_notification(self, data: NotificationCreate) -> Notification:
        notification = Notification(
            user_id=data.user_id,
            incident_id=data.incident_id,
            type=data.type,
            title=data.title,
            message=data.message,
            channel=data.channel.value,
            status="pending",
        )
        return await self.repository.create(notification)
