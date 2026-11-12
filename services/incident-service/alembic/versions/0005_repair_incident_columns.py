"""repair columns expected by the incident model

Revision ID: 0005_repair_incident_columns
Revises: 0004_priority_scores_table
"""
from typing import Sequence, Union

from alembic import op


revision: str = "0005_repair_incident_columns"
down_revision: Union[str, None] = "0004_priority_scores_table"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("""
        ALTER TABLE incidents.incidents
        ADD COLUMN IF NOT EXISTS assigned_technician_id UUID
    """)
    op.execute("""
        UPDATE incidents.incidents
        SET status = CASE status
            WHEN 'reported' THEN 'CREATED'
            WHEN 'verified' THEN 'SCORED'
            WHEN 'assigned' THEN 'DISPATCHED'
            WHEN 'in_progress' THEN 'ACCEPTED'
            WHEN 'resolved' THEN 'RESOLVED'
            WHEN 'rejected' THEN 'CANCELLED'
            WHEN 'closed' THEN 'CANCELLED'
            ELSE status
        END
        WHERE status IN (
            'reported', 'verified', 'assigned', 'in_progress',
            'resolved', 'rejected', 'closed'
        )
    """)


def downgrade() -> None:
    op.drop_column("incidents", "assigned_technician_id", schema="incidents")
