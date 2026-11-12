"""
Assignment service — CRUD + dispatch lifecycle hooks.
"""
import uuid
import logging
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import HTTPException, status

from app.models.assignment import Assignment
from app.repositories.assignment_repository import AssignmentRepository
from app.schemas.assignment import AssignmentCreate, AssignmentUpdate

logger = logging.getLogger(__name__)


class AssignmentService:
    def __init__(self, repository: AssignmentRepository) -> None:
        self.repository = repository

    async def list_assignments(
        self,
        skip: int = 0,
        limit: int = 100,
        incident_ids: Optional[List[uuid.UUID]] = None,
    ) -> List[Assignment]:
        if incident_ids:
            return await self.repository.get_by_incident_ids(incident_ids)
        return await self.repository.get_all(skip=skip, limit=limit)

    async def get_assignment(self, assignment_id: uuid.UUID) -> Assignment:
        a = await self.repository.get_by_id(assignment_id)
        if not a:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Assignment {assignment_id} not found",
            )
        return a

    async def get_assignments_by_technician(
        self,
        technician_id: uuid.UUID,
        status: Optional[str] = None,
    ) -> List[Assignment]:
        return await self.repository.get_by_technician_id(technician_id, status=status)

    async def create_assignment(self, data: AssignmentCreate) -> Assignment:
        from app.services.event_publisher import publish_dispatch_assigned

        assignment = Assignment(
            incident_id=data.incident_id,
            technician_id=data.technician_id,
            citizen_id=data.citizen_id,
            status="pending",
        )
        assignment = await self.repository.create(assignment)

        await publish_dispatch_assigned(
            incident_id=assignment.incident_id,
            technician_id=assignment.technician_id,
            assignment_id=assignment.id,
            citizen_id=assignment.citizen_id,
        )
        return assignment

    async def update_assignment(
        self, assignment_id: uuid.UUID, data: AssignmentUpdate
    ) -> Assignment:
        from app.services.dispatch_service import (
            on_assignment_accepted,
            on_assignment_completed,
            on_assignment_refused,
        )

        assignment = await self.get_assignment(assignment_id)
        old_status = assignment.status

        update_data = data.model_dump(exclude_unset=True)
        for field, value in update_data.items():
            setattr(assignment, field, value.value if hasattr(value, "value") else value)

        # Auto-fill timestamps on status transitions
        new_status_val = update_data.get("status")
        if new_status_val is not None:
            new_status_str = new_status_val.value if hasattr(new_status_val, "value") else new_status_val
            if new_status_str == "accepted" and assignment.accepted_at is None:
                assignment.accepted_at = datetime.now(timezone.utc)
            elif new_status_str == "completed" and assignment.completed_at is None:
                assignment.completed_at = datetime.now(timezone.utc)

        assignment = await self.repository.update(assignment)
        new_status = assignment.status

        # Fire lifecycle hooks after DB flush
        if old_status != new_status:
            if new_status == "accepted":
                try:
                    await on_assignment_accepted(assignment)
                except Exception as exc:
                    logger.error("on_assignment_accepted failed: %s", exc)
            elif new_status == "completed":
                try:
                    await on_assignment_completed(assignment)
                except Exception as exc:
                    logger.error("on_assignment_completed failed: %s", exc)
            elif new_status == "refused":
                try:
                    await on_assignment_refused(assignment)
                except Exception as exc:
                    logger.error("on_assignment_refused failed: %s", exc)

        return assignment
