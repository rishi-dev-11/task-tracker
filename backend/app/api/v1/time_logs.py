from datetime import date
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.time_log import ActiveTimerOut, TimeLogListResponse, TimeLogOut
from app.services.time_log_service import NoActiveTimerError, TimeLogService

time_logs_router = APIRouter(prefix="/time-logs", tags=["time-logs"])


@time_logs_router.get("/active", response_model=ActiveTimerOut | None)
async def get_active_timer(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> ActiveTimerOut | None:
    """Return the user's currently active timer, or null."""
    service = TimeLogService(db)
    return await service.get_active_timer(current_user.id)


@time_logs_router.post("/active/stop", response_model=TimeLogOut)
async def stop_active_timer(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> TimeLogOut:
    """Stop whichever timer is currently running for the authenticated user."""
    service = TimeLogService(db)
    try:
        return await service.stop_active_timer(current_user.id)
    except NoActiveTimerError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc


@time_logs_router.get("", response_model=TimeLogListResponse)
async def list_time_logs(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    task_id: UUID | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> TimeLogListResponse:
    """List paginated time-log history for the authenticated user."""
    if from_date is not None and to_date is not None and from_date > to_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="from_date must be less than or equal to to_date.",
        )

    service = TimeLogService(db)
    items, total = await service.list_time_logs(
        current_user.id,
        user_timezone=current_user.timezone,
        task_id=task_id,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
        offset=offset,
    )
    return TimeLogListResponse(items=items, total=total, limit=limit, offset=offset)
