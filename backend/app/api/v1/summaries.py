from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.time_log import DailySummaryOut
from app.services.summary_service import SummaryService

summaries_router = APIRouter(prefix="/summaries", tags=["summaries"])


@summaries_router.get("/daily", response_model=DailySummaryOut)
async def get_daily_summary(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
    target_date: Annotated[date | None, Query(alias="date")] = None,
) -> DailySummaryOut:
    """Return timezone-aware daily productivity summary for the selected local day."""
    service = SummaryService(db)
    return await service.get_daily_summary(
        current_user.id,
        user_timezone=current_user.timezone,
        target_date=target_date,
    )
