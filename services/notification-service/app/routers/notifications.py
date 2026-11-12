import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.repositories.notification_repository import NotificationRepository
from app.schemas.notification import NotificationCreate, NotificationRead
from app.services.notification_service import NotificationService

router = APIRouter(prefix="/api/v1/notifications", tags=["notifications"])


def get_service(db: AsyncSession = Depends(get_db)) -> NotificationService:
    return NotificationService(NotificationRepository(db))


@router.get("/", response_model=list[NotificationRead])
async def list_notifications(
    skip: int = 0,
    limit: int = 100,
    service: NotificationService = Depends(get_service),
):
    return await service.list_notifications(skip=skip, limit=limit)


@router.get("/user/{user_id}", response_model=list[NotificationRead])
async def get_by_user(
    user_id: uuid.UUID,
    unread: bool = False,
    service: NotificationService = Depends(get_service),
):
    return await service.get_by_user(user_id, unread=unread)


@router.patch("/user/{user_id}/read-all", response_model=dict)
async def mark_all_read(
    user_id: uuid.UUID,
    service: NotificationService = Depends(get_service),
):
    return await service.mark_all_read(user_id)


@router.patch("/{notification_id}/read", response_model=NotificationRead)
async def mark_as_read(
    notification_id: uuid.UUID,
    service: NotificationService = Depends(get_service),
):
    return await service.mark_as_read(notification_id)


@router.delete("/{notification_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_notification(
    notification_id: uuid.UUID,
    service: NotificationService = Depends(get_service),
):
    await service.delete_notification(notification_id)


@router.get("/{notification_id}", response_model=NotificationRead)
async def get_notification(
    notification_id: uuid.UUID,
    service: NotificationService = Depends(get_service),
):
    return await service.get_notification(notification_id)


@router.post("/", response_model=NotificationRead, status_code=status.HTTP_201_CREATED)
async def create_notification(
    data: NotificationCreate,
    service: NotificationService = Depends(get_service),
):
    return await service.create_notification(data)
