from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.task import Task, TaskStatus
from app.models.time_log import TimeLog
from app.schemas.time_log import (
    DailySummaryOut,
    PerTaskBreakdownItem,
    RecentActivityItem,
    TaskCountSummary,
)


class SummaryService:
    """Timezone-aware daily productivity summary calculations."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def get_daily_summary(
        self,
        user_id: UUID,
        *,
        user_timezone: str,
        target_date: date | None = None,
    ) -> DailySummaryOut:
        """Compute daily summary for target_date in user_timezone, splitting midnight sessions."""
        tz = ZoneInfo(user_timezone)
        now_utc = datetime.now(UTC)
        resolved_date = target_date if target_date is not None else now_utc.astimezone(tz).date()

        day_start_utc = datetime.combine(resolved_date, time.min, tzinfo=tz).astimezone(UTC)
        day_end_utc = datetime.combine(
            resolved_date + timedelta(days=1),
            time.min,
            tzinfo=tz,
        ).astimezone(UTC)

        # Task counts across all non-deleted tasks owned by user_id
        counts_stmt = (
            select(Task.status, func.count(Task.id))
            .where(Task.user_id == user_id, Task.deleted_at.is_(None))
            .group_by(Task.status)
        )
        counts_rows = (await self._db.execute(counts_stmt)).all()
        counts_map: dict[TaskStatus, int] = {status: int(cnt) for status, cnt in counts_rows}
        task_counts = TaskCountSummary(
            pending=counts_map.get(TaskStatus.PENDING, 0),
            in_progress=counts_map.get(TaskStatus.IN_PROGRESS, 0),
            completed=counts_map.get(TaskStatus.COMPLETED, 0),
        )

        # Fetch all time logs overlapping [day_start_utc, day_end_utc)
        logs_stmt = (
            select(TimeLog, Task)
            .join(Task, TimeLog.task_id == Task.id)
            .where(
                TimeLog.user_id == user_id,
                TimeLog.started_at < day_end_utc,
                or_(
                    TimeLog.ended_at.is_(None),
                    TimeLog.ended_at > day_start_utc,
                ),
            )
            .order_by(TimeLog.started_at.desc(), TimeLog.id.asc())
        )
        log_rows = (await self._db.execute(logs_stmt)).all()

        total_tracked_seconds = 0
        per_task_map: dict[UUID, PerTaskBreakdownItem] = {}
        recent_activity: list[RecentActivityItem] = []

        for row in log_rows:
            log = row.TimeLog
            task = row.Task
            effective_end = log.ended_at if log.ended_at is not None else now_utc
            clamped_start = max(log.started_at, day_start_utc)
            clamped_end = min(effective_end, day_end_utc)

            if clamped_end <= clamped_start:
                continue

            overlap_seconds = int((clamped_end - clamped_start).total_seconds())
            total_tracked_seconds += overlap_seconds

            task_deleted = task.deleted_at is not None
            existing = per_task_map.get(task.id)
            if existing is None:
                per_task_map[task.id] = PerTaskBreakdownItem(
                    task_id=task.id,
                    title=task.title,
                    status=task.status,
                    task_deleted=task_deleted,
                    tracked_seconds_today=overlap_seconds,
                )
            else:
                existing.tracked_seconds_today += overlap_seconds

            full_duration = (
                max(0, int((log.ended_at - log.started_at).total_seconds()))
                if log.ended_at is not None
                else None
            )
            recent_activity.append(
                RecentActivityItem(
                    id=log.id,
                    task_id=task.id,
                    task_title=task.title,
                    task_deleted=task_deleted,
                    started_at=log.started_at,
                    ended_at=log.ended_at,
                    tracked_seconds_today=overlap_seconds,
                    duration_seconds=full_duration,
                )
            )

        per_task_breakdown = sorted(
            per_task_map.values(),
            key=lambda item: item.tracked_seconds_today,
            reverse=True,
        )

        return DailySummaryOut(
            date=resolved_date,
            timezone=user_timezone,
            total_tracked_seconds=total_tracked_seconds,
            distinct_tasks_worked_count=len(per_task_map),
            task_counts=task_counts,
            per_task_breakdown=per_task_breakdown,
            recent_activity=recent_activity[:20],
        )
