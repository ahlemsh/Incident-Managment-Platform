"""add technician_profiles table and migrate data from technicians schema

Revision ID: 0003
Revises: 0002
Create Date: 2026-10-04

Creates:
  - users.technician_profiles  (technician profile data co-located with Users service)

Migrates:
  - INSERT INTO users.technician_profiles SELECT ... FROM technicians.technicians
    (ON CONFLICT DO NOTHING — safe to run multiple times)
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ── users.technician_profiles ──────────────────────────────────────────
    op.create_table(
        "technician_profiles",
        sa.Column(
            "id",
            UUID(as_uuid=True),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column("user_id", UUID(as_uuid=True), nullable=False),
        sa.Column("specialization", sa.String(100), nullable=True),
        sa.Column(
            "availability_status",
            sa.String(20),
            nullable=False,
            server_default="available",
        ),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        schema="users",
    )

    # Unique constraint on user_id (one profile per user)
    op.create_unique_constraint(
        "uq_technician_profiles_user_id",
        "technician_profiles",
        ["user_id"],
        schema="users",
    )

    # FK to users.users
    op.create_foreign_key(
        "fk_technician_profiles_user_id",
        "technician_profiles",
        "users",
        ["user_id"],
        ["id"],
        source_schema="users",
        referent_schema="users",
        ondelete="CASCADE",
    )

    # Index on user_id
    op.create_index(
        "ix_technician_profiles_user_id",
        "technician_profiles",
        ["user_id"],
        schema="users",
    )

    # CHECK constraint on availability_status
    op.execute(
        "ALTER TABLE users.technician_profiles "
        "ADD CONSTRAINT ck_technician_profiles_availability_status "
        "CHECK (availability_status IN ('available', 'busy', 'offline'))"
    )

    # ── Migrate existing data from technicians schema ──────────────────────
    # Runs as INSERT ... SELECT with ON CONFLICT DO NOTHING so it is idempotent.
    # The technicians.technicians table may not exist if starting fresh — wrap in
    # a DO block so the migration succeeds on a clean database too.
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = 'technicians'
                  AND table_name   = 'technicians'
            ) THEN
                INSERT INTO users.technician_profiles
                    (id, user_id, specialization, availability_status,
                     latitude, longitude, created_at, updated_at)
                SELECT
                    id, user_id, specialization, availability_status,
                    latitude, longitude, created_at, updated_at
                FROM technicians.technicians
                ON CONFLICT (user_id) DO NOTHING;
            END IF;
        END
        $$;
        """
    )


def downgrade() -> None:
    op.drop_constraint(
        "fk_technician_profiles_user_id",
        "technician_profiles",
        schema="users",
        type_="foreignkey",
    )
    op.drop_index("ix_technician_profiles_user_id", table_name="technician_profiles", schema="users")
    op.drop_table("technician_profiles", schema="users")
