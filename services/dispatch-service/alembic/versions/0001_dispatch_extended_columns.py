"""dispatch: add accepted_at, escalated_at, escalation_count, citizen_id columns

Revision ID: 0001_dispatch_extended
Revises: efc0d79053dd
Create Date: 2024-01-01 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID


# revision identifiers, used by Alembic.
revision: str = "0001_dispatch_extended"
down_revision: Union[str, None] = "efc0d79053dd"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "assignments",
        sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True),
        schema="assignments",
    )
    op.add_column(
        "assignments",
        sa.Column("escalated_at", sa.DateTime(timezone=True), nullable=True),
        schema="assignments",
    )
    op.add_column(
        "assignments",
        sa.Column(
            "escalation_count",
            sa.Integer(),
            nullable=False,
            server_default="0",
        ),
        schema="assignments",
    )
    op.add_column(
        "assignments",
        sa.Column("citizen_id", UUID(as_uuid=True), nullable=True),
        schema="assignments",
    )
    op.create_index(
        op.f("ix_assignments_assignments_citizen_id"),
        "assignments",
        ["citizen_id"],
        unique=False,
        schema="assignments",
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_assignments_assignments_citizen_id"),
        table_name="assignments",
        schema="assignments",
    )
    op.drop_column("assignments", "citizen_id", schema="assignments")
    op.drop_column("assignments", "escalation_count", schema="assignments")
    op.drop_column("assignments", "escalated_at", schema="assignments")
    op.drop_column("assignments", "accepted_at", schema="assignments")
