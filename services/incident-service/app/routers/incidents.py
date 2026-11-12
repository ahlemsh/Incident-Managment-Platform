import logging
import uuid
from typing import Any, Optional

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.incident import Incident
from app.repositories.incident_repository import IncidentRepository
from app.schemas.incident import IncidentCreate, IncidentRead, IncidentUpdate
from app.services.incident_service import IncidentService

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/incidents", tags=["incidents"])


def get_service(db: AsyncSession = Depends(get_db)) -> IncidentService:
    return IncidentService(IncidentRepository(db))


@router.get("/", response_model=list[IncidentRead], include_in_schema=False)
@router.get("", response_model=list[IncidentRead])
async def list_incidents(
    skip: int = 0,
    limit: int = 100,
    status: Optional[str] = None,
    citizen_id: Optional[uuid.UUID] = None,
    x_user_id: str = Header("", alias="X-User-Id"),
    x_user_role: str = Header("", alias="X-User-Role"),
    service: IncidentService = Depends(get_service),
):
    # Citizens can only see their own incidents
    if x_user_role == "citizen":
        try:
            citizen_id = uuid.UUID(x_user_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="X-User-Id invalide")

    return await service.list_incidents(
        skip=skip, limit=limit, status=status, citizen_id=citizen_id
    )


@router.get("/dashboard")
async def dashboard(
    x_user_role: str = Header("", alias="X-User-Role"),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    if x_user_role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Dashboard access requires admin role",
        )

    # --- incidents_by_status ---
    status_counts_result = await db.execute(
        select(Incident.status, func.count(Incident.id).label("cnt"))
        .group_by(Incident.status)
    )
    status_counts: dict[str, int] = {
        "CREATED": 0,
        "SCORED": 0,
        "DISPATCHED": 0,
        "ACCEPTED": 0,
        "RESOLVED": 0,
        "CANCELLED": 0,
    }
    for row in status_counts_result:
        if row.status in status_counts:
            status_counts[row.status] = row.cnt

    # --- total_incidents ---
    total_result = await db.execute(select(func.count(Incident.id)))
    total_incidents: int = total_result.scalar_one_or_none() or 0

    # --- recent_incidents (last 20) ---
    recent_result = await db.execute(
        select(Incident).order_by(Incident.created_at.desc()).limit(20)
    )
    recent_incidents = list(recent_result.scalars().all())

    # --- Enrich with assignment info from dispatch-service ---
    assignment_map: dict[str, Any] = {}
    if recent_incidents:
        incident_ids = ",".join(str(inc.id) for inc in recent_incidents)
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                resp = await client.get(
                    "http://smartcity-dispatch-service:8005/api/v1/assignments/",
                    params={"incident_ids": incident_ids},
                )
                if resp.status_code == 200:
                    assignments_data = resp.json()
                    # Build a map: incident_id -> first assignment
                    for asgn in (assignments_data if isinstance(assignments_data, list) else []):
                        iid = str(asgn.get("incident_id", ""))
                        if iid and iid not in assignment_map:
                            assignment_map[iid] = {
                                "id": asgn.get("id"),
                                "technician_id": asgn.get("technician_id"),
                                "status": asgn.get("status"),
                                "assigned_at": asgn.get("assigned_at"),
                            }
        except Exception as exc:
            logger.warning("Failed to fetch assignments from dispatch-service: %s", exc)

    # --- unread_notification_count from notification-service ---
    unread_count = 0
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(
                "http://smartcity-notification-service:8006/api/v1/notifications/unread-count"
            )
            if resp.status_code == 200:
                data = resp.json()
                unread_count = data.get("count", 0)
    except Exception as exc:
        logger.warning("Failed to fetch unread count from notification-service: %s", exc)

    recent_list = [
        {
            "id": str(inc.id),
            "title": inc.title,
            "category": inc.category,
            "status": inc.status,
            "priority": inc.priority,
            "citizen_id": str(inc.citizen_id),
            "created_at": inc.created_at.isoformat() if inc.created_at else None,
            "assignment": assignment_map.get(str(inc.id)),
        }
        for inc in recent_incidents
    ]

    return {
        "incidents_by_status": status_counts,
        "recent_incidents_with_assignment": recent_list,
        "total_incidents": total_incidents,
        "unread_notification_count": unread_count,
    }


@router.get("/{incident_id}", response_model=IncidentRead)
async def get_incident(
    incident_id: uuid.UUID,
    service: IncidentService = Depends(get_service),
):
    return await service.get_incident(incident_id)


@router.post("/", response_model=IncidentRead,
             status_code=status.HTTP_201_CREATED, include_in_schema=False)
@router.post("", response_model=IncidentRead, status_code=status.HTTP_201_CREATED)
async def create_incident(
    data: IncidentCreate,
    x_user_id: str = Header("", alias="X-User-Id"),
    service: IncidentService = Depends(get_service),
):
    # Force citizen_id from the JWT header injected by the api-gateway
    # This prevents the frontend from spoofing another user's ID
    if x_user_id:
        try:
            data = data.model_copy(update={"citizen_id": uuid.UUID(x_user_id)})
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="X-User-Id invalide",
            )
    return await service.create_incident(data)


@router.patch("/{incident_id}", response_model=IncidentRead)
async def update_incident(
    incident_id: uuid.UUID,
    data: IncidentUpdate,
    service: IncidentService = Depends(get_service),
):
    return await service.update_incident(incident_id, data)


@router.delete("/{incident_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_incident(
    incident_id: uuid.UUID,
    x_user_id: str = Header("", alias="X-User-Id"),
    x_user_role: str = Header("", alias="X-User-Role"),
    service: IncidentService = Depends(get_service),
):
    incident = await service.get_incident(incident_id)
    if x_user_role != "admin" and str(incident.citizen_id) != x_user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Non autorisé à supprimer cet incident.",
        )
    await service.delete_incident(incident_id)
