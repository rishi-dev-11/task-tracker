from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Integer, String, Text, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin
from app.db.types import CITEXT

if TYPE_CHECKING:
    from app.models.task import Task
    from app.models.time_log import TimeLog


class User(UUIDPrimaryKeyMixin, TimestampMixin, Base):
    """Application user account."""

    __tablename__ = "users"

    email: Mapped[str] = mapped_column(CITEXT(), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    timezone: Mapped[str] = mapped_column(String(64), nullable=False, server_default="UTC")
    daily_focus_target_minutes: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        server_default="240",
    )
    auto_complete_on_stop: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
    )
    idle_reminder_enabled: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        server_default=text("false"),
    )
    token_version: Mapped[int] = mapped_column(
        Integer,
        nullable=False,
        server_default="1",
    )

    tasks: Mapped[list["Task"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )
    time_logs: Mapped[list["TimeLog"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )
