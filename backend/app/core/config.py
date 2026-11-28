from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_FILE = Path(__file__).resolve().parents[3] / ".env"


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=ROOT_ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Task & Time Tracker API"
    api_v1_prefix: str = "/api/v1"
    environment: str = "development"

    database_url: str = Field(
        default="postgresql+asyncpg://task_tracker_user:local_dev_password_123@localhost:5432/task_tracker"
    )
    test_database_url: str = Field(
        default="postgresql+asyncpg://task_tracker_user:local_dev_password_123@localhost:5432/task_tracker_test"
    )

    jwt_secret_key: str = Field(min_length=16)
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440
    cookie_secure: bool = False
    cors_origins: str = "http://localhost:3000"

    llm_api_key: str = ""
    llm_model: str = "gemini-2.5-flash"
    ai_api_key: str = ""
    ai_model: str = "gemini-2.5-flash"
    gemini_api_key: str = ""
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = "noreply@chronotask.local"

    @property
    def effective_gemini_api_key(self) -> str:
        return (self.gemini_api_key or self.ai_api_key or self.llm_api_key).strip()

    @property
    def effective_ai_model(self) -> str:
        return (self.ai_model or self.llm_model).strip() or "gemini-2.5-flash"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
