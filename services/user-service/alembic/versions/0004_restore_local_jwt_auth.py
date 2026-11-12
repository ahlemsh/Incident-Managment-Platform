"""restore users table for local JWT authentication

Revision ID: 0004
Revises: 0003
"""
from alembic import op


revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        DO $$
        BEGIN
            IF to_regclass('users.users') IS NULL
               AND to_regclass('users.users_v1') IS NOT NULL THEN
                ALTER TABLE users.users_v1 RENAME TO users;
            END IF;
        END $$;
    """)


def downgrade() -> None:
    op.execute("""
        DO $$
        BEGIN
            IF to_regclass('users.users') IS NOT NULL
               AND to_regclass('users.users_v1') IS NULL THEN
                ALTER TABLE users.users RENAME TO users_v1;
            END IF;
        END $$;
    """)
