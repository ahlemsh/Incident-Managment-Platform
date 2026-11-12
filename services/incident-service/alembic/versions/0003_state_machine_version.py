"""state machine: add version column and migrate status values

Revision ID: 0003_state_machine_version
Revises: 0002_add_photo_url
Create Date: 2024-01-01 00:01:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0003_state_machine_version'
down_revision: Union[str, None] = '0002_add_photo_url'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add version column for optimistic locking
    op.add_column(
        'incidents',
        sa.Column('version', sa.Integer(), nullable=False, server_default='0'),
        schema='incidents',
    )

    # Add assigned_technician_id column
    op.add_column(
        'incidents',
        sa.Column('assigned_technician_id', sa.UUID(), nullable=True),
        schema='incidents',
    )

    # Migrate old status values to new state machine values
    op.execute("""
        UPDATE incidents.incidents SET status = CASE
            WHEN status = 'reported'    THEN 'CREATED'
            WHEN status = 'verified'    THEN 'SCORED'
            WHEN status = 'assigned'    THEN 'DISPATCHED'
            WHEN status = 'in_progress' THEN 'ACCEPTED'
            WHEN status = 'resolved'    THEN 'RESOLVED'
            WHEN status IN ('rejected', 'closed') THEN 'CANCELLED'
            ELSE 'CREATED'
        END
    """)


def downgrade() -> None:
    # Reverse status migration (best-effort)
    op.execute("""
        UPDATE incidents.incidents SET status = CASE
            WHEN status = 'CREATED'     THEN 'reported'
            WHEN status = 'SCORED'      THEN 'verified'
            WHEN status = 'DISPATCHED'  THEN 'assigned'
            WHEN status = 'ACCEPTED'    THEN 'in_progress'
            WHEN status = 'RESOLVED'    THEN 'resolved'
            WHEN status = 'CANCELLED'   THEN 'rejected'
            ELSE 'reported'
        END
    """)

    op.drop_column('incidents', 'assigned_technician_id', schema='incidents')
    op.drop_column('incidents', 'version', schema='incidents')
