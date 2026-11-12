"""normalize legacy incident priority values

Revision ID: 0006_priority_casefix
Revises: 0005_repair_incident_columns
"""
from typing import Sequence, Union

from alembic import op


revision: str = "0006_priority_casefix"
down_revision: Union[str, None] = "0005_repair_incident_columns"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("""
        UPDATE incidents.incidents
        SET priority = lower(priority)
        WHERE lower(priority) IN ('low', 'medium', 'high', 'critical')
          AND priority <> lower(priority)
    """)


def downgrade() -> None:
    # Restoring mixed-case legacy values is not a safe reversible operation.
    pass
