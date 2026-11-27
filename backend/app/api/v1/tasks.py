from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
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
from app.services.enhance_service import enhance_task_input
from app.services.task_service import TaskNotFoundError, TaskService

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
async def enhance_task(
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
