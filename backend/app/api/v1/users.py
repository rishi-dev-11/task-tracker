from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import UpdateTimezoneRequest, UserOut
from app.services.auth_service import update_user_timezone

users_router = APIRouter(prefix="/users", tags=["users"])


@users_router.patch("/me", response_model=UserOut)
async def update_me(
    payload: UpdateTimezoneRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    """Update the authenticated user's profile settings (timezone)."""
    return await update_user_timezone(db, user=current_user, timezone=payload.timezone)
