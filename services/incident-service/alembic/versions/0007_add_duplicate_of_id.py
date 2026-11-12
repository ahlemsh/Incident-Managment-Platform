from typing import Sequence, Union

from alembic import op


revision: str = "0007_add_duplicate_of_id"
down_revision: Union[str, None] = "0006_priority_casefix"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        "ALTER TABLE incidents.incidents "
        "ADD COLUMN IF NOT EXISTS duplicate_of_id UUID"
    )


def downgrade() -> None:
    op.execute(
        "ALTER TABLE incidents.incidents DROP COLUMN IF EXISTS duplicate_of_id"
    )