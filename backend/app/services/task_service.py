from datetime import UTC, datetime, timedelta
from uuid import UUID

from sqlalchemy import Boolean, Integer, Select, case, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.task import Task, TaskStatus
from app.models.time_log import TimeLog
from app.schemas.task import SortOrder, TaskOut, TaskSortBy
from app.services.enhance_service import heuristic_normalize_task


class TaskNotFoundError(Exception):
    """Raised when a task does not exist, is soft-deleted, or belongs to another user."""


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class TaskService:
    """User-scoped business logic for task CRUD and soft deletion."""

    def __init__(self, db: AsyncSession) -> None:
        self._db = db

    def _base_active_query(self, user_id: UUID) -> Select[Task]:
        return select(Task).where(
            Task.user_id == user_id,
            Task.deleted_at.is_(None),
        )

    async def _build_task_out(self, user_id: UUID, task: Task) -> TaskOut:
        stats_stmt = select(
            func.coalesce(
                func.sum(
                    case(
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
                ),
                0,
            ).label("total_tracked_seconds"),
            func.coalesce(
                cast(
                    func.max(case((TimeLog.ended_at.is_(None), 1), else_=0)),
                    Boolean,
                ),
                False,
            ).label("has_active_timer"),
        ).where(
            TimeLog.task_id == task.id,
            TimeLog.user_id == user_id,
        )
        row = (await self._db.execute(stats_stmt)).one()
        return TaskOut(
            id=task.id,
            user_id=task.user_id,
            title=task.title,
            description=task.description,
            raw_input=task.raw_input,
            status=task.status,
            total_tracked_seconds=int(row.total_tracked_seconds),
            has_active_timer=bool(row.has_active_timer),
            created_at=task.created_at,
            updated_at=task.updated_at,
        )

    async def create_task(
        self,
        user_id: UUID,
        *,
        title: str | None,
        description: str | None,
        raw_input: str | None,
        status: TaskStatus,
    ) -> TaskOut:
        """Create a user-owned task, deriving title from raw_input if omitted."""
        resolved_title = title
        resolved_description = description
        if not resolved_title and raw_input is not None:
            normalized = heuristic_normalize_task(raw_input)
            resolved_title = normalized.title
            if resolved_description is None:
                resolved_description = normalized.description

        assert resolved_title is not None
        task = Task(
            user_id=user_id,
            title=resolved_title[:255],
            description=resolved_description,
            raw_input=raw_input,
            status=status,
        )
        self._db.add(task)
        await self._db.commit()
        await self._db.refresh(task)
        return TaskOut(
            id=task.id,
            user_id=task.user_id,
            title=task.title,
            description=task.description,
            raw_input=task.raw_input,
            status=task.status,
            total_tracked_seconds=0,
            has_active_timer=False,
            created_at=task.created_at,
            updated_at=task.updated_at,
        )

    async def list_tasks(
        self,
        user_id: UUID,
        *,
        status: TaskStatus | None = None,
        search: str | None = None,
        sort_by: TaskSortBy = "created_at",
        order: SortOrder = "desc",
        limit: int = 20,
        offset: int = 0,
    ) -> tuple[list[TaskOut], int]:
        """List non-deleted tasks for user_id with filtering, sorting, and tracking stats."""
        filters = [Task.user_id == user_id, Task.deleted_at.is_(None)]
        if status is not None:
            filters.append(Task.status == status)
        if search is not None and search.strip():
            pattern = f"%{_escape_like(search.strip())}%"
            filters.append(
                or_(
                    Task.title.ilike(pattern, escape="\\"),
                    Task.description.ilike(pattern, escape="\\"),
                )
            )

        total_stmt = select(func.count(Task.id)).where(*filters)
        total = int((await self._db.execute(total_stmt)).scalar_one())

        agg_subquery = (
            select(
                TimeLog.task_id.label("task_id"),
                func.coalesce(
                    func.sum(
                        case(
                            (
                                TimeLog.ended_at.is_not(None),
                                cast(
                                    func.floor(
                                        func.extract(
                                            "epoch",
                                            TimeLog.ended_at - TimeLog.started_at,
                                        )
                                    ),
                                    Integer,
                                ),
                            ),
                            else_=0,
                        )
                    ),
                    0,
                ).label("total_tracked_seconds"),
                func.coalesce(
                    cast(
                        func.max(case((TimeLog.ended_at.is_(None), 1), else_=0)),
                        Boolean,
                    ),
                    False,
                ).label("has_active_timer"),
            )
            .where(TimeLog.user_id == user_id)
            .group_by(TimeLog.task_id)
            .subquery()
        )

        sort_column = {
            "created_at": Task.created_at,
            "updated_at": Task.updated_at,
            "status": Task.status,
            "title": func.lower(Task.title),
            "total_tracked_seconds": func.coalesce(agg_subquery.c.total_tracked_seconds, 0),
        }[sort_by]
        order_expr = sort_column.asc() if order == "asc" else sort_column.desc()

        stmt = (
            select(
                Task,
                func.coalesce(agg_subquery.c.total_tracked_seconds, 0).label(
                    "total_tracked_seconds"
                ),
                func.coalesce(agg_subquery.c.has_active_timer, False).label(
                    "has_active_timer"
                ),
            )
            .outerjoin(agg_subquery, Task.id == agg_subquery.c.task_id)
            .where(*filters)
            .order_by(order_expr, Task.id.asc())
            .limit(limit)
            .offset(offset)
        )

        rows = (await self._db.execute(stmt)).all()
        items = [
            TaskOut(
                id=row.Task.id,
                user_id=row.Task.user_id,
                title=row.Task.title,
                description=row.Task.description,
                raw_input=row.Task.raw_input,
                status=row.Task.status,
                total_tracked_seconds=int(row.total_tracked_seconds),
                has_active_timer=bool(row.has_active_timer),
                created_at=row.Task.created_at,
                updated_at=row.Task.updated_at,
            )
            for row in rows
        ]
        return items, total

    async def get_task(self, user_id: UUID, task_id: UUID) -> TaskOut:
        """Retrieve a single non-deleted task owned by user_id."""
        result = await self._db.execute(
            self._base_active_query(user_id).where(Task.id == task_id)
        )
        task = result.scalar_one_or_none()
        if task is None:
            raise TaskNotFoundError("Task not found.")
        return await self._build_task_out(user_id, task)

    async def update_task(
        self,
        user_id: UUID,
        task_id: UUID,
        *,
        title: str | None = None,
        description: str | None = None,
        update_description: bool = False,
        status: TaskStatus | None = None,
    ) -> TaskOut:
        """Update fields on a non-deleted task owned by user_id."""
        result = await self._db.execute(
            self._base_active_query(user_id).where(Task.id == task_id)
        )
        task = result.scalar_one_or_none()
        if task is None:
            raise TaskNotFoundError("Task not found.")

        if title is not None:
            task.title = title
        if update_description:
            task.description = description
        if status is not None:
            task.status = status

        await self._db.commit()
        await self._db.refresh(task)
        return await self._build_task_out(user_id, task)

    async def delete_task(self, user_id: UUID, task_id: UUID) -> None:
        """Soft-delete a task and stop any active timer on it atomically."""
        result = await self._db.execute(
            self._base_active_query(user_id).where(Task.id == task_id)
        )
        task = result.scalar_one_or_none()
        if task is None:
            raise TaskNotFoundError("Task not found.")

        now = datetime.now(UTC)
        active_log_res = await self._db.execute(
            select(TimeLog).where(
                TimeLog.task_id == task.id,
                TimeLog.user_id == user_id,
                TimeLog.ended_at.is_(None),
            )
        )
        active_log = active_log_res.scalar_one_or_none()
        if active_log is not None:
            active_log.ended_at = max(
                now,
                active_log.started_at + timedelta(microseconds=1),
            )

        task.deleted_at = now
        await self._db.commit()
