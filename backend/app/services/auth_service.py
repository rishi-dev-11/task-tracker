import asyncio
import hashlib
import secrets
import smtplib
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import hash_password, verify_password
from app.models.password_reset import PasswordResetToken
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


async def update_user_preferences(
    db: AsyncSession,
    *,
    user: User,
    timezone: str | None = None,
    daily_focus_target_minutes: int | None = None,
    auto_complete_on_stop: bool | None = None,
    idle_reminder_enabled: bool | None = None,
) -> User:
    """Update the authenticated user's preferences."""
    if timezone is not None:
        user.timezone = timezone
    if daily_focus_target_minutes is not None:
        user.daily_focus_target_minutes = daily_focus_target_minutes
    if auto_complete_on_stop is not None:
        user.auto_complete_on_stop = auto_complete_on_stop
    if idle_reminder_enabled is not None:
        user.idle_reminder_enabled = idle_reminder_enabled
    await db.commit()
    await db.refresh(user)
    return user


async def change_user_password(
    db: AsyncSession,
    *,
    user: User,
    current_password: str,
    new_password: str,
) -> None:
    """Verify current password and update to a new Argon2id hash."""
    if not verify_password(current_password, user.password_hash):
        raise InvalidCredentialsError("Current password is incorrect.")
    user.password_hash = hash_password(new_password)
    user.token_version += 1
    await db.commit()


def _hash_reset_token(token: str) -> str:
    return hashlib.sha256(token.strip().encode("utf-8")).hexdigest()


def _send_reset_email(to_email: str, code: str) -> bool:
    settings = get_settings()
    if not settings.smtp_host.strip():
        return False
    msg = EmailMessage()
    msg["Subject"] = "ChronoTask Password Reset Code"
    msg["From"] = settings.smtp_from_email
    msg["To"] = to_email
    msg.set_content(
        f"Your ChronoTask password reset code is: {code}\n\n"
        "This code expires in 15 minutes and can only be used once."
    )
    with smtplib.SMTP(settings.smtp_host.strip(), settings.smtp_port, timeout=5) as server:
        server.starttls()
        if settings.smtp_user and settings.smtp_password:
            server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(msg)
    return True


async def create_password_reset_token(
    db: AsyncSession,
    *,
    email: str,
) -> str | None:
    """Create a 15-minute single-use reset code if email exists. Returns code in dev/no-SMTP."""
    normalized_email = email.strip().lower()
    user = (
        await db.execute(select(User).where(User.email == normalized_email))
    ).scalar_one_or_none()
    if user is None:
        return None

    now = datetime.now(UTC)
    # Invalidate prior unused tokens for this user
    await db.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        )
        .values(used_at=now)
    )

    raw_code = f"{secrets.randbelow(900000) + 100000}"
    record = PasswordResetToken(
        user_id=user.id,
        token_hash=_hash_reset_token(raw_code),
        expires_at=now + timedelta(minutes=15),
    )
    db.add(record)
    await db.commit()

    settings = get_settings()
    sent = False
    try:
        sent = await asyncio.to_thread(_send_reset_email, user.email, raw_code)
    except OSError:
        sent = False

    if settings.environment in {"development", "test"} and not sent:
        return raw_code
    return None


async def reset_password_with_token(
    db: AsyncSession,
    *,
    email: str,
    token: str,
    new_password: str,
) -> None:
    """Verify reset token and update user's password atomically."""
    normalized_email = email.strip().lower()
    user = (
        await db.execute(select(User).where(User.email == normalized_email))
    ).scalar_one_or_none()
    if user is None:
        raise InvalidCredentialsError("Invalid or expired reset code.")

    now = datetime.now(UTC)
    token_hash = _hash_reset_token(token)
    reset_record = (
        await db.execute(
            select(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.token_hash == token_hash,
                PasswordResetToken.used_at.is_(None),
                PasswordResetToken.expires_at > now,
            )
            .with_for_update()
        )
    ).scalar_one_or_none()

    if reset_record is None:
        raise InvalidCredentialsError("Invalid or expired reset code.")

    user.password_hash = hash_password(new_password)
    user.token_version += 1
    reset_record.used_at = now
    await db.commit()
