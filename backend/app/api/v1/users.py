from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import UpdatePreferencesRequest, UserOut
from app.services.auth_service import update_user_preferences

users_router = APIRouter(prefix="/users", tags=["users"])


@users_router.patch("/me", response_model=UserOut)
async def update_me(
    payload: UpdatePreferencesRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    """Update the authenticated user's profile and workspace preferences."""
    return await update_user_preferences(
        db,
        user=current_user,
        timezone=payload.timezone,
        daily_focus_target_minutes=payload.daily_focus_target_minutes,
        auto_complete_on_stop=payload.auto_complete_on_stop,
        idle_reminder_enabled=payload.idle_reminder_enabled,
    )
