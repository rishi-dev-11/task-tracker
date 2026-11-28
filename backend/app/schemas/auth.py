from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def validate_iana_timezone(value: str) -> str:
    """Validate that the provided string is a recognized IANA timezone."""
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Timezone must not be empty.")
    try:
        ZoneInfo(cleaned)
    except ZoneInfoNotFoundError as exc:
        raise ValueError(f"Invalid IANA timezone: {cleaned}") from exc
    return cleaned


class RegisterRequest(BaseModel):
    """Request payload for user registration."""

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    timezone: str = Field(default="UTC", max_length=64)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("timezone")
    @classmethod
    def check_timezone(cls, value: str) -> str:
        return validate_iana_timezone(value)


class LoginRequest(BaseModel):
    """Request payload for user login."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class UpdatePreferencesRequest(BaseModel):
    """Request payload for updating the current user's preferences."""

    timezone: str | None = Field(default=None, min_length=1, max_length=64)
    daily_focus_target_minutes: int | None = Field(default=None, ge=15, le=960)
    auto_complete_on_stop: bool | None = None
    idle_reminder_enabled: bool | None = None

    @field_validator("timezone")
    @classmethod
    def check_timezone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return validate_iana_timezone(value)


class ChangePasswordRequest(BaseModel):
    """Request payload for changing the current user's password."""

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ForgotPasswordRequest(BaseModel):
    """Request payload to initiate a password reset."""

    email: EmailStr

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class ForgotPasswordResponse(BaseModel):
    """Response after initiating password reset."""

    message: str
    dev_reset_code: str | None = None


class ResetPasswordRequest(BaseModel):
    """Request payload to verify reset token and set a new password."""

    email: EmailStr
    token: str = Field(min_length=4, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class UserOut(BaseModel):
    """Public user representation (never includes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    timezone: str
    daily_focus_target_minutes: int = 240
    auto_complete_on_stop: bool = False
    idle_reminder_enabled: bool = False
    created_at: datetime
    updated_at: datetime
