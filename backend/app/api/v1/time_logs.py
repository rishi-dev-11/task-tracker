import csv
import io
from datetime import date
from typing import Annotated
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.task import SortOrder
from app.schemas.time_log import (
    ActiveTimerOut,
    TimeLogListResponse,
    TimeLogOut,
    TimeLogSortBy,
    TimerStopRequest,
)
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
    payload: TimerStopRequest | None = None,
) -> TimeLogOut:
    """Stop whichever timer is currently running for the authenticated user."""
    service = TimeLogService(db)
    try:
        return await service.stop_active_timer(
            current_user.id,
            mark_completed=payload.mark_completed if payload else False,
        )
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
    search: Annotated[str | None, Query(max_length=100)] = None,
    sort_by: TimeLogSortBy = "started_at",
    order: SortOrder = "desc",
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
    items, total, total_duration_seconds = await service.list_time_logs(
        current_user.id,
        user_timezone=current_user.timezone,
        task_id=task_id,
        from_date=from_date,
        to_date=to_date,
        search=search,
        sort_by=sort_by,
        order=order,
        limit=limit,
        offset=offset,
    )
    return TimeLogListResponse(
        items=items,
        total=total,
        total_duration_seconds=total_duration_seconds,
        limit=limit,
        offset=offset,
    )


@time_logs_router.get("/export")
async def export_time_logs_csv(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    from_date: date | None = None,
    to_date: date | None = None,
) -> Response:
    """Export user's time logs as a CSV file formatted in their configured timezone."""
    if from_date is not None and to_date is not None and from_date > to_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="from_date must be less than or equal to to_date.",
        )

    service = TimeLogService(db)
    items, _, _ = await service.list_time_logs(
        current_user.id,
        user_timezone=current_user.timezone,
        from_date=from_date,
        to_date=to_date,
        limit=1000,
        offset=0,
    )
    tz = ZoneInfo(current_user.timezone)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["id", "task_title", "task_deleted", "started_at", "ended_at", "duration_seconds"]
    )
    for item in items:
        writer.writerow(
            [
                str(item.id),
                item.task_title,
                str(item.task_deleted).lower(),
                item.started_at.astimezone(tz).isoformat(),
                item.ended_at.astimezone(tz).isoformat() if item.ended_at else "",
                item.duration_seconds if item.duration_seconds is not None else "",
            ]
        )

    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="time-logs.csv"'},
    )
