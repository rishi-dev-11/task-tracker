from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict

from app.models.task import TaskStatus

TimeLogSortBy = Literal["started_at", "duration"]


class TimerStopRequest(BaseModel):
    """Optional payload when stopping an active timer."""

    mark_completed: bool = False


class TimeLogOut(BaseModel):
    """Public time-log record."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    task_id: UUID
    task_title: str
    task_deleted: bool
    started_at: datetime
    ended_at: datetime | None
    duration_seconds: int | None
    created_at: datetime
    updated_at: datetime


class ActiveTimerOut(BaseModel):
    """Currently running timer with server_now for clock-skew reconciliation."""

    id: UUID
    user_id: UUID
    task_id: UUID
    task_title: str
    task_deleted: bool
    started_at: datetime
    server_now: datetime


class TimeLogListResponse(BaseModel):
    """Paginated time-log history response."""

    items: list[TimeLogOut]
    total: int
    total_duration_seconds: int = 0
    limit: int
    offset: int


class TaskCountSummary(BaseModel):
    """Counts of active (non-deleted) tasks by status."""

    pending: int
    in_progress: int
    completed: int


class PerTaskBreakdownItem(BaseModel):
    """Per-task tracked seconds for the selected local calendar day."""

    task_id: UUID
    title: str
    status: TaskStatus
    task_deleted: bool
    tracked_seconds_today: int


class RecentActivityItem(BaseModel):
    """Recent time-log entry overlapping the selected local calendar day."""

    id: UUID
    task_id: UUID
    task_title: str
    task_deleted: bool
    started_at: datetime
    ended_at: datetime | None
    tracked_seconds_today: int
    duration_seconds: int | None


class DailySummaryOut(BaseModel):
    """Timezone-aware daily productivity summary."""

    date: date
    timezone: str
    total_tracked_seconds: int
    distinct_tasks_worked_count: int
    task_counts: TaskCountSummary
    per_task_breakdown: list[PerTaskBreakdownItem]
    recent_activity: list[RecentActivityItem]
