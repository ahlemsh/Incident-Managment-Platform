"""add photo_url to incidents

Revision ID: 0002_add_photo_url
Revises: 2b96e0755a52
Create Date: 2024-01-01 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0002_add_photo_url'
down_revision: Union[str, None] = '2b96e0755a52'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'incidents',
        sa.Column('photo_url', sa.Text(), nullable=True),
        schema='incidents'
    )


def downgrade() -> None:
    op.drop_column('incidents', 'photo_url', schema='incidents')
