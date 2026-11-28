from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.task import TaskStatus

TaskSortBy = Literal["created_at", "updated_at", "status", "title", "total_tracked_seconds"]
SortOrder = Literal["asc", "desc"]


class TaskCreateRequest(BaseModel):
    """Request payload for creating a task."""

    title: str | None = Field(default=None, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    raw_input: str | None = Field(default=None, max_length=2000)
    status: TaskStatus = TaskStatus.PENDING

    @model_validator(mode="after")
    def validate_title_or_raw_input(self) -> "TaskCreateRequest":
        cleaned_title = self.title.strip() if self.title is not None else ""
        cleaned_raw = self.raw_input.strip() if self.raw_input is not None else ""
        if not cleaned_title and not cleaned_raw:
            raise ValueError("Either 'title' or 'raw_input' must be non-empty.")
        self.title = cleaned_title or None
        if self.description is not None:
            self.description = self.description.strip() or None
        return self


class TaskUpdateRequest(BaseModel):
    """Request payload for updating a task."""

    title: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, max_length=5000)
    status: TaskStatus | None = None

    @model_validator(mode="after")
    def validate_non_empty_patch(self) -> "TaskUpdateRequest":
        if not self.model_fields_set:
            raise ValueError("At least one field must be provided to update.")
        if self.title is not None:
            cleaned = self.title.strip()
            if not cleaned:
                raise ValueError("Title cannot be empty.")
            self.title = cleaned
        if self.description is not None:
            self.description = self.description.strip() or None
        return self


class TaskOut(BaseModel):
    """Public task representation with aggregated tracking metrics."""

    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID
    title: str
    description: str | None
    raw_input: str | None
    status: TaskStatus
    total_tracked_seconds: int = 0
    has_active_timer: bool = False
    created_at: datetime
    updated_at: datetime


class TaskListResponse(BaseModel):
    """Paginated task list response."""

    items: list[TaskOut]
    total: int
    limit: int
    offset: int


class TaskEnhanceRequest(BaseModel):
    """Request payload for optional AI natural-language task enhancement."""

    raw_input: str = Field(min_length=2, max_length=2000)

    @model_validator(mode="after")
    def validate_non_blank(self) -> "TaskEnhanceRequest":
        if len(self.raw_input.strip()) < 2:
            raise ValueError("raw_input must be at least 2 characters.")
        return self


class TaskEnhanceResponse(BaseModel):
    """Structured task suggestion returned by AI or deterministic fallback."""

    title: str
    description: str
    raw_input: str
    enhanced_by_ai: bool
