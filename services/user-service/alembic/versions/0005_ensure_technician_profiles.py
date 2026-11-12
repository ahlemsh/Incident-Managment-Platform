"""ensure technician profiles exist after legacy user migrations

Revision ID: 0005
Revises: 0004
"""
from alembic import op


revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        CREATE TABLE IF NOT EXISTS users.technician_profiles (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID NOT NULL,
            specialization VARCHAR(100),
            availability_status VARCHAR(20) NOT NULL DEFAULT 'available',
            latitude DOUBLE PRECISION,
            longitude DOUBLE PRECISION,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT uq_technician_profiles_user_id UNIQUE (user_id),
            CONSTRAINT fk_technician_profiles_user_id
                FOREIGN KEY (user_id) REFERENCES users.users (id) ON DELETE CASCADE,
            CONSTRAINT ck_technician_profiles_availability_status
                CHECK (availability_status IN ('available', 'busy', 'offline'))
        )
    """)
    op.execute("""
        CREATE UNIQUE INDEX IF NOT EXISTS ix_technician_profiles_user_id
        ON users.technician_profiles (user_id)
    """)
    op.execute("""
        DO $$
        BEGIN
            IF to_regclass('technicians.technicians') IS NOT NULL THEN
                INSERT INTO users.technician_profiles
                    (id, user_id, specialization, availability_status,
                     latitude, longitude, created_at, updated_at)
                SELECT
                    id, user_id, specialization, availability_status,
                    latitude, longitude, created_at, updated_at
                FROM technicians.technicians
                ON CONFLICT (user_id) DO NOTHING;
            END IF;
        END $$;
    """)




def downgrade() -> None:
    op.drop_table("technician_profiles", schema="users")
