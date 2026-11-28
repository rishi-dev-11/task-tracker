from typing import Annotated, Literal

from fastapi import Cookie, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.csrf import CSRF_COOKIE_NAME
from app.core.security import (
    create_access_token,
    decode_access_token_payload,
    generate_csrf_token,
)
from app.db.session import get_db
from app.models.user import User

ACCESS_COOKIE_NAME = "access_token"


def _cookie_samesite(cookie_secure: bool) -> Literal["none", "lax"]:
    return "none" if cookie_secure else "lax"


def set_auth_cookies(response: Response, user: User) -> str:
    """Attach HttpOnly JWT session cookie and readable CSRF cookie."""
    settings = get_settings()
    max_age = settings.access_token_expire_minutes * 60
    access_token = create_access_token(user.id, user.token_version)
    csrf_token = generate_csrf_token()
    samesite = _cookie_samesite(settings.cookie_secure)

    response.set_cookie(
        key=ACCESS_COOKIE_NAME,
        value=access_token,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=samesite,
        path="/",
        max_age=max_age,
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=samesite,
        path="/",
        max_age=max_age,
    )
    return csrf_token


def clear_auth_cookies(response: Response) -> None:
    """Clear authentication and CSRF cookies."""
    settings = get_settings()
    samesite = _cookie_samesite(settings.cookie_secure)
    response.delete_cookie(
        key=ACCESS_COOKIE_NAME,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=samesite,
        path="/",
    )
    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        httponly=False,
        secure=settings.cookie_secure,
        samesite=samesite,
        path="/",
    )


async def get_current_user(
    db: Annotated[AsyncSession, Depends(get_db)],
    access_token: Annotated[str | None, Cookie(alias=ACCESS_COOKIE_NAME)] = None,
) -> User:
    """Derive the authenticated user strictly from the verified HttpOnly cookie."""
    if not access_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    parsed = decode_access_token_payload(access_token)
    if parsed is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
        )

    user_id, token_version = parsed
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None or user.token_version != token_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
        )
    return user
