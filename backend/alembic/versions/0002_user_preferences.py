"""Add user preference columns (daily focus target, timer preferences).

Revision ID: 0002_user_preferences
Revises: 0001_initial_schema
Create Date: 2026-11-28 20:05:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0002_user_preferences"
down_revision: str | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "daily_focus_target_minutes",
            sa.Integer(),
            server_default="240",
            nullable=False,
        ),
    )
    op.add_column(
        "users",
        sa.Column(
            "auto_complete_on_stop",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )
    op.add_column(
        "users",
        sa.Column(
            "idle_reminder_enabled",
            sa.Boolean(),
            server_default=sa.text("false"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "idle_reminder_enabled")
    op.drop_column("users", "auto_complete_on_stop")
    op.drop_column("users", "daily_focus_target_minutes")
