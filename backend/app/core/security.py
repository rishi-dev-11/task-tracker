import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import jwt
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

from app.core.config import get_settings

password_hasher = PasswordHash((Argon2Hasher(),))


def hash_password(password: str) -> str:
    """Hash a plaintext password using Argon2id."""
    return password_hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a plaintext password against an Argon2id hash."""
    return password_hasher.verify(plain_password, hashed_password)


def create_access_token(user_id: UUID, token_version: int = 1) -> str:
    """Create a signed HS256 JWT access token for a user."""
    settings = get_settings()
    now = datetime.now(UTC)
    expire = now + timedelta(minutes=settings.access_token_expire_minutes)
    payload: dict[str, Any] = {
        "sub": str(user_id),
        "ver": token_version,
        "iat": now,
        "exp": expire,
    }
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token_payload(token: str) -> tuple[UUID, int] | None:
    """Decode and validate a JWT access token, returning (user_id, token_version) or None."""
    settings = get_settings()
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
        sub = payload.get("sub")
        ver = payload.get("ver", 1)
        if not isinstance(sub, str) or not isinstance(ver, int):
            return None
        return UUID(sub), ver
    except (jwt.PyJWTError, ValueError):
        return None


def decode_access_token(token: str) -> UUID | None:
    """Decode and validate a JWT access token, returning the user UUID or None."""
    parsed = decode_access_token_payload(token)
    return parsed[0] if parsed is not None else None


def generate_csrf_token() -> str:
    """Generate a cryptographically secure double-submit CSRF token."""
    return secrets.token_urlsafe(32)


def verify_csrf_token(cookie_token: str | None, header_token: str | None) -> bool:
    """Constant-time comparison for double-submit CSRF tokens."""
    if not cookie_token or not header_token:
        return False
    return secrets.compare_digest(cookie_token, header_token)
