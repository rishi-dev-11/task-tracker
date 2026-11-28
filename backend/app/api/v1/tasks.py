from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.models.task import TaskStatus
from app.models.user import User
from app.schemas.task import (
    SortOrder,
    TaskCreateRequest,
    TaskEnhanceRequest,
    TaskEnhanceResponse,
    TaskListResponse,
    TaskOut,
    TaskSortBy,
    TaskUpdateRequest,
)
from app.schemas.time_log import TimeLogOut, TimerStopRequest
from app.services.ai_service import enhance_task_input
from app.services.task_service import TaskNotFoundError, TaskService
from app.services.time_log_service import (
    ActiveTimerConflictError,
    NoActiveTimerError,
    TimeLogService,
)

tasks_router = APIRouter(prefix="/tasks", tags=["tasks"])


@tasks_router.post("", response_model=TaskOut, status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: TaskCreateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> TaskOut:
    """Create a new task owned by the authenticated user."""
    service = TaskService(db)
    return await service.create_task(
        current_user.id,
        title=payload.title,
        description=payload.description,
        raw_input=payload.raw_input,
        status=payload.status,
    )


@tasks_router.get("", response_model=TaskListResponse)
async def list_tasks(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    task_status: Annotated[TaskStatus | None, Query(alias="status")] = None,
    search: Annotated[str | None, Query(max_length=100)] = None,
    sort_by: TaskSortBy = "created_at",
    order: SortOrder = "desc",
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> TaskListResponse:
    """List non-deleted tasks for the authenticated user."""
    service = TaskService(db)
    items, total = await service.list_tasks(
        current_user.id,
        status=task_status,
        search=search,
        sort_by=sort_by,
        order=order,
        limit=limit,
        offset=offset,
    )
    return TaskListResponse(items=items, total=total, limit=limit, offset=offset)


@tasks_router.post("/enhance", response_model=TaskEnhanceResponse)
@limiter.limit("20/minute")
async def enhance_task(
    request: Request,
    payload: TaskEnhanceRequest,
    _current_user: Annotated[User, Depends(get_current_user)],
) -> TaskEnhanceResponse:
    """Optionally enhance raw task input via AI with deterministic fallback."""
    return await enhance_task_input(payload.raw_input)


@tasks_router.get("/{task_id}", response_model=TaskOut)
async def get_task(
    task_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> TaskOut:
    """Retrieve a single task owned by the authenticated user."""
    service = TaskService(db)
    try:
        return await service.get_task(current_user.id, task_id)
    except TaskNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        ) from exc


@tasks_router.patch("/{task_id}", response_model=TaskOut)
async def update_task(
    task_id: UUID,
    payload: TaskUpdateRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> TaskOut:
    """Update a task owned by the authenticated user."""
    service = TaskService(db)
    try:
        return await service.update_task(
            current_user.id,
            task_id,
            title=payload.title,
            description=payload.description,
            update_description="description" in payload.model_fields_set,
            status=payload.status,
        )
    except TaskNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        ) from exc


@tasks_router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_task(
    task_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    """Soft-delete a task and close any active timer without deleting historical logs."""
    service = TaskService(db)
    try:
        await service.delete_task(current_user.id, task_id)
    except TaskNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        ) from exc


@tasks_router.post(
    "/{task_id}/timer/start",
    response_model=TimeLogOut,
    status_code=status.HTTP_201_CREATED,
)
async def start_task_timer(
    task_id: UUID,
    response: Response,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    switch: bool = False,
) -> TimeLogOut:
    """Start a timer for task_id (201 new, 200 idempotent same-task, 409 conflict)."""
    service = TimeLogService(db)
    try:
        time_log, created_new = await service.start_timer(
            current_user.id,
            task_id,
            switch=switch,
        )
    except TaskNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        ) from exc
    except ActiveTimerConflictError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc

    if not created_new:
        response.status_code = status.HTTP_200_OK
    return time_log


@tasks_router.post("/{task_id}/timer/stop", response_model=TimeLogOut)
async def stop_task_timer(
    task_id: UUID,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    payload: TimerStopRequest | None = None,
) -> TimeLogOut:
    """Stop the active timer on task_id, optionally marking the task completed."""
    service = TimeLogService(db)
    try:
        return await service.stop_task_timer(
            current_user.id,
            task_id,
            mark_completed=payload.mark_completed if payload else False,
        )
    except TaskNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found.",
        ) from exc
    except NoActiveTimerError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
