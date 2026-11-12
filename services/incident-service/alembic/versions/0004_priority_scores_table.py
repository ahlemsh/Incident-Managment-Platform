"""add priority_scores table and migrate data from prioritization schema

Revision ID: 0004_priority_scores_table
Revises: 0003_state_machine_version
Create Date: 2024-01-01 00:02:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0004_priority_scores_table'
down_revision: Union[str, None] = '0003_state_machine_version'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("CREATE SCHEMA IF NOT EXISTS incidents")

    op.create_table(
        'priority_scores',
        sa.Column('id', sa.UUID(), nullable=False,
                  server_default=sa.text('gen_random_uuid()')),
        sa.Column('incident_id', sa.UUID(), nullable=False),
        sa.Column('score', sa.Float(), nullable=False),
        sa.Column('base_score', sa.Float(), nullable=False),
        sa.Column('urgency_bonus', sa.Float(), nullable=False, server_default='0'),
        sa.Column('nearby_count', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('reason', sa.Text(), nullable=True),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            server_default=sa.text('now()'),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ['incident_id'],
            ['incidents.incidents.id'],
            ondelete='CASCADE',
        ),
        sa.PrimaryKeyConstraint('id'),
        schema='incidents',
    )

    op.create_index(
        'ix_incidents_priority_scores_incident_id',
        'priority_scores',
        ['incident_id'],
        unique=False,
        schema='incidents',
    )

    # Migrate existing data from prioritization.priorities if the schema exists
    op.execute("""
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = 'prioritization'
                  AND table_name   = 'priorities'
            ) THEN
                INSERT INTO incidents.priority_scores
                    (id, incident_id, score, base_score, urgency_bonus, nearby_count, reason, created_at)
                SELECT
                    id,
                    incident_id,
                    score,
                    score,       -- base_score approximated as score
                    0,           -- urgency_bonus unknown, default 0
                    0,           -- nearby_count unknown, default 0
                    reason,
                    created_at
                FROM prioritization.priorities
                ON CONFLICT DO NOTHING;
            END IF;
        END
        $$;
    """)


def downgrade() -> None:
    op.drop_index(
        'ix_incidents_priority_scores_incident_id',
        table_name='priority_scores',
        schema='incidents',
    )
    op.drop_table('priority_scores', schema='incidents')
