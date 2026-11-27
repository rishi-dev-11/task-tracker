from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password, verify_password
from app.models.user import User


class EmailAlreadyRegisteredError(Exception):
    """Raised when attempting to register with an email already in use."""


class InvalidCredentialsError(Exception):
    """Raised when login email or password is incorrect."""


async def register_user(
    db: AsyncSession,
    *,
    email: str,
    password: str,
    timezone: str,
) -> User:
    """Create a new user with an Argon2id-hashed password."""
    normalized_email = email.strip().lower()
    user = User(
        email=normalized_email,
        password_hash=hash_password(password),
        timezone=timezone,
    )
    db.add(user)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise EmailAlreadyRegisteredError("Email is already registered.") from exc
    await db.refresh(user)
    return user


async def authenticate_user(
    db: AsyncSession,
    *,
    email: str,
    password: str,
) -> User:
    """Verify user credentials and return the authenticated user."""
    normalized_email = email.strip().lower()
    result = await db.execute(select(User).where(User.email == normalized_email))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(password, user.password_hash):
        raise InvalidCredentialsError("Invalid email or password.")
    return user


async def update_user_timezone(
    db: AsyncSession,
    *,
    user: User,
    timezone: str,
) -> User:
    """Update the authenticated user's IANA timezone."""
    user.timezone = timezone
    await db.commit()
    await db.refresh(user)
    return user
