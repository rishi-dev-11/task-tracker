from datetime import UTC, date, datetime, time, timedelta
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import Integer, case, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.task import Task, TaskStatus
from app.models.time_log import TimeLog
from app.models.user import User
from app.schemas.task import SortOrder
from app.schemas.time_log import ActiveTimerOut, TimeLogOut, TimeLogSortBy
from app.services.task_service import TaskNotFoundError, _escape_like


class ActiveTimerConflictError(Exception):
    """Raised when starting a timer while another task already has an active timer."""


class NoActiveTimerError(Exception):
    """Raised when attempting to stop a timer that is not currently running."""


def _compute_duration_seconds(started_at: datetime, ended_at: datetime | None) -> int | None:
    if ended_at is None:
        return None
    return max(0, int((ended_at - started_at).total_seconds()))


def _to_time_log_out(log: TimeLog, task: Task) -> TimeLogOut:
    return TimeLogOut(
        id=log.id,
        user_id=log.user_id,
        task_id=log.task_id,
        task_title=task.title,
        task_deleted=task.deleted_at is not None,
        started_at=log.started_at,
        ended_at=log.ended_at,
        duration_seconds=_compute_duration_seconds(log.started_at, log.ended_at),
        created_at=log.created_at,
        updated_at=log.updated_at,
    )


class TimeLogService:
    """Transactional time-tracking operations scoped by user_id."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    async def start_timer(
        self,
        user_id: UUID,
        task_id: UUID,
        *,
        switch: bool = False,
    ) -> tuple[TimeLogOut, bool]:
        """Start a timer for task_id. Returns (TimeLogOut, created_new)."""
        # Lock user row to serialize concurrent start requests for this user
        await self._db.execute(
            select(User.id).where(User.id == user_id).with_for_update()
        )

        task_res = await self._db.execute(
            select(Task).where(
                Task.id == task_id,
                Task.user_id == user_id,
                Task.deleted_at.is_(None),
            )
        )
        task = task_res.scalar_one_or_none()
        if task is None:
            raise TaskNotFoundError("Task not found.")

        active_res = await self._db.execute(
            select(TimeLog).where(
                TimeLog.user_id == user_id,
                TimeLog.ended_at.is_(None),
            )
        )
        active_log = active_res.scalar_one_or_none()

        now = datetime.now(UTC)
        if active_log is not None:
            if active_log.task_id == task_id:
                return _to_time_log_out(active_log, task), False
            if not switch:
                raise ActiveTimerConflictError(
                    "Another timer is already running. Stop it before starting a new one."
                )
            active_log.ended_at = max(
                now,
                active_log.started_at + timedelta(microseconds=1),
            )
            await self._db.flush()

        if task.status == TaskStatus.PENDING:
            task.status = TaskStatus.IN_PROGRESS

        new_log = TimeLog(
            user_id=user_id,
            task_id=task_id,
            started_at=now,
            ended_at=None,
        )
        self._db.add(new_log)
        await self._db.commit()
        await self._db.refresh(new_log)
        return _to_time_log_out(new_log, task), True

    async def stop_task_timer(
        self,
        user_id: UUID,
        task_id: UUID,
        *,
        mark_completed: bool = False,
    ) -> TimeLogOut:
        """Stop the active timer on task_id for user_id."""
        task_res = await self._db.execute(
            select(Task).where(
                Task.id == task_id,
                Task.user_id == user_id,
                Task.deleted_at.is_(None),
            )
        )
        task = task_res.scalar_one_or_none()
        if task is None:
            raise TaskNotFoundError("Task not found.")

        active_res = await self._db.execute(
            select(TimeLog)
            .where(
                TimeLog.user_id == user_id,
                TimeLog.task_id == task_id,
                TimeLog.ended_at.is_(None),
            )
            .with_for_update()
        )
        active_log = active_res.scalar_one_or_none()
        if active_log is None:
            raise NoActiveTimerError("No active timer found for this task.")

        now = datetime.now(UTC)
        active_log.ended_at = max(
            now,
            active_log.started_at + timedelta(microseconds=1),
        )
        if mark_completed:
            task.status = TaskStatus.COMPLETED
        await self._db.commit()
        await self._db.refresh(active_log)
        return _to_time_log_out(active_log, task)

    async def stop_active_timer(
        self,
        user_id: UUID,
        *,
        mark_completed: bool = False,
    ) -> TimeLogOut:
        """Stop whichever timer is currently active for user_id."""
        stmt = (
            select(TimeLog, Task)
            .join(Task, TimeLog.task_id == Task.id)
            .where(
                TimeLog.user_id == user_id,
                TimeLog.ended_at.is_(None),
            )
            .with_for_update()
        )
        row = (await self._db.execute(stmt)).one_or_none()
        if row is None:
            raise NoActiveTimerError("No active timer is currently running.")

        active_log, task = row.TimeLog, row.Task
        now = datetime.now(UTC)
        active_log.ended_at = max(
            now,
            active_log.started_at + timedelta(microseconds=1),
        )
        if mark_completed:
            task.status = TaskStatus.COMPLETED
        await self._db.commit()
        await self._db.refresh(active_log)
        return _to_time_log_out(active_log, task)

    async def get_active_timer(self, user_id: UUID) -> ActiveTimerOut | None:
        """Return the currently running timer for user_id, or None."""
        stmt = (
            select(TimeLog, Task)
            .join(Task, TimeLog.task_id == Task.id)
            .where(
                TimeLog.user_id == user_id,
                TimeLog.ended_at.is_(None),
            )
        )
        row = (await self._db.execute(stmt)).one_or_none()
        if row is None:
            return None

        log, task = row.TimeLog, row.Task
        return ActiveTimerOut(
            id=log.id,
            user_id=log.user_id,
            task_id=log.task_id,
            task_title=task.title,
            task_deleted=task.deleted_at is not None,
            started_at=log.started_at,
            server_now=datetime.now(UTC),
        )

    async def list_time_logs(
        self,
        user_id: UUID,
        *,
        user_timezone: str,
        task_id: UUID | None = None,
        from_date: date | None = None,
        to_date: date | None = None,
        search: str | None = None,
        sort_by: TimeLogSortBy = "started_at",
        order: SortOrder = "desc",
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[TimeLogOut], int, int]:
        """List paginated time logs for user_id, joining task metadata."""
        filters = [TimeLog.user_id == user_id]
        if task_id is not None:
            filters.append(TimeLog.task_id == task_id)

        tz = ZoneInfo(user_timezone)
        if from_date is not None:
            start_utc = datetime.combine(from_date, time.min, tzinfo=tz).astimezone(UTC)
            filters.append(TimeLog.started_at >= start_utc)
        if to_date is not None:
            end_utc = datetime.combine(
                to_date + timedelta(days=1),
                time.min,
                tzinfo=tz,
            ).astimezone(UTC)
            filters.append(TimeLog.started_at < end_utc)

        if search and search.strip():
            pattern = f"%{_escape_like(search.strip())}%"
            filters.append(Task.title.ilike(pattern, escape="\\"))

        duration_expr = case(
            (
                TimeLog.ended_at.is_not(None),
                cast(
                    func.floor(
                        func.extract("epoch", TimeLog.ended_at - TimeLog.started_at)
                    ),
                    Integer,
                ),
            ),
            else_=0,
        )

        agg_stmt = (
            select(
                func.count(TimeLog.id).label("total"),
                func.coalesce(func.sum(duration_expr), 0).label("total_duration"),
            )
            .select_from(TimeLog)
            .join(Task, TimeLog.task_id == Task.id)
            .where(*filters)
        )
        agg_row = (await self._db.execute(agg_stmt)).one()
        total = int(agg_row.total)
        total_duration_seconds = int(agg_row.total_duration)

        if sort_by == "duration":
            sort_expr = case(
                (
                    TimeLog.ended_at.is_not(None),
                    cast(
                        func.floor(
                            func.extract("epoch", TimeLog.ended_at - TimeLog.started_at)
                        ),
                        Integer,
                    ),
                ),
                else_=-1,
            )
            order_expr = sort_expr.asc() if order == "asc" else sort_expr.desc()
        else:
            order_expr = (
                TimeLog.started_at.asc() if order == "asc" else TimeLog.started_at.desc()
            )

        stmt = (
            select(TimeLog, Task)
            .join(Task, TimeLog.task_id == Task.id)
            .where(*filters)
            .order_by(order_expr, TimeLog.id.asc())
            .limit(limit)
            .offset(offset)
        )
        rows = (await self._db.execute(stmt)).all()
        items = [_to_time_log_out(row.TimeLog, row.Task) for row in rows]
        return items, total, total_duration_seconds
