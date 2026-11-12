"""
Dispatch service — assignments router.
All /api/v1/assignments/* endpoints.
"""
import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.repositories.assignment_repository import AssignmentRepository
from app.schemas.assignment import AssignmentCreate, AssignmentRead, AssignmentUpdate
from app.services.assignment_service import AssignmentService

router = APIRouter(prefix="/api/v1/assignments", tags=["assignments"])


def get_service(db: AsyncSession = Depends(get_db)) -> AssignmentService:
    return AssignmentService(AssignmentRepository(db))


@router.get("/", response_model=List[AssignmentRead])
async def list_assignments(
    skip: int = 0,
    limit: int = 100,
    incident_ids: Optional[str] = Query(
        default=None,
        description="Comma-separated incident UUIDs (used by dashboard internal call)",
    ),
    service: AssignmentService = Depends(get_service),
):
    """
    List assignments.
    Supports ?incident_ids=<uuid>,<uuid>,... for the Incidents dashboard read model.
    """
    parsed_ids: Optional[List[uuid.UUID]] = None
    if incident_ids:
        try:
            parsed_ids = [uuid.UUID(i.strip()) for i in incident_ids.split(",") if i.strip()]
        except ValueError:
            parsed_ids = None

    return await service.list_assignments(skip=skip, limit=limit, incident_ids=parsed_ids)


@router.get("/technician/{technician_id}", response_model=List[AssignmentRead])
async def get_assignments_by_technician(
    technician_id: uuid.UUID,
    status: Optional[str] = Query(
        default=None,
        description="Filter by status (pending, accepted, completed, cancelled)",
    ),
    service: AssignmentService = Depends(get_service),
):
    """
    List all assignments for a specific technician.
    Optional filter: ?status=pending
    """
    return await service.get_assignments_by_technician(technician_id, status=status)


@router.get("/{assignment_id}", response_model=AssignmentRead)
async def get_assignment(
    assignment_id: uuid.UUID,
    service: AssignmentService = Depends(get_service),
):
    return await service.get_assignment(assignment_id)


@router.post("/", response_model=AssignmentRead, status_code=status.HTTP_201_CREATED)
async def create_assignment(
    data: AssignmentCreate,
    service: AssignmentService = Depends(get_service),
):
    return await service.create_assignment(data)


@router.patch("/{assignment_id}", response_model=AssignmentRead)
async def update_assignment(
    assignment_id: uuid.UUID,
    data: AssignmentUpdate,
    service: AssignmentService = Depends(get_service),
):
    return await service.update_assignment(assignment_id, data)
