"""cascade_delete_task_time_logs

Revision ID: 350a5bf164e4
Revises: 0003_password_reset_tokens
Create Date: 2026-11-28 23:00:12.747562

"""
from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

# revision identifiers, used by Alembic.
revision: str = '350a5bf164e4'
down_revision: str | Sequence[str] | None = '0003_password_reset_tokens'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        "DELETE FROM time_logs WHERE task_id IN "
        "(SELECT id FROM tasks WHERE deleted_at IS NOT NULL)"
    )
    op.execute("DELETE FROM tasks WHERE deleted_at IS NOT NULL")
    op.drop_index("ix_tasks_user_active_status", table_name="tasks")
    op.drop_column("tasks", "deleted_at")
    op.create_index("ix_tasks_user_active_status", "tasks", ["user_id", "status"])
    op.drop_constraint("time_logs_task_id_fkey", "time_logs", type_="foreignkey")
    op.create_foreign_key(
        "time_logs_task_id_fkey",
        "time_logs",
        "tasks",
        ["task_id"],
        ["id"],
        ondelete="CASCADE",
    )


def downgrade() -> None:
    op.drop_constraint("time_logs_task_id_fkey", "time_logs", type_="foreignkey")
    op.create_foreign_key(
        "time_logs_task_id_fkey",
        "time_logs",
        "tasks",
        ["task_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.drop_index("ix_tasks_user_active_status", table_name="tasks")
    op.add_column(
        "tasks",
        sa.Column(
            "deleted_at",
            postgresql.TIMESTAMP(timezone=True),
            autoincrement=False,
            nullable=True,
        ),
    )
    op.create_index(
        "ix_tasks_user_active_status",
        "tasks",
        ["user_id", "status"],
        postgresql_where=sa.text("deleted_at IS NULL"),
    )
