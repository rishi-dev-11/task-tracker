import json
import logging
import re

import httpx
from pydantic import BaseModel, ValidationError

from app.core.config import get_settings
from app.schemas.task import TaskEnhanceResponse

logger = logging.getLogger(__name__)

LLM_TIMEOUT_SECONDS = 5.0


class _LLMTaskPayload(BaseModel):
    title: str
    description: str | None = None


def heuristic_normalize_task(raw_input: str) -> TaskEnhanceResponse:
    """Deterministically extract a clean title and description from raw text."""
    normalized_lines = [line.strip() for line in raw_input.splitlines() if line.strip()]
    collapsed = re.sub(r"\s+", " ", " ".join(normalized_lines)).strip()
    if not collapsed:
        collapsed = "Untitled task"

    # Split on first sentence boundary or newline for a concise title
    first_line = normalized_lines[0] if normalized_lines else collapsed
    sentence_match = re.split(r"(?<=[.!?])\s+", first_line, maxsplit=1)
    candidate_title = sentence_match[0].strip()

    if len(candidate_title) > 120:
        candidate_title = candidate_title[:117].rstrip() + "..."

    description: str | None = None
    if len(normalized_lines) > 1:
        description = "\n".join(normalized_lines[1:]).strip() or None
    elif len(sentence_match) > 1 and sentence_match[1].strip():
        description = sentence_match[1].strip()
    elif collapsed != candidate_title:
        description = collapsed

    return TaskEnhanceResponse(
        title=candidate_title,
        description=description,
        raw_input=raw_input,
        ai_enhanced=False,
    )


async def enhance_task_input(raw_input: str) -> TaskEnhanceResponse:
    """Enhance raw task text via LLM with a 5s timeout and deterministic fallback."""
    settings = get_settings()
    api_key = settings.effective_ai_api_key.strip()
    if not api_key:
        return heuristic_normalize_task(raw_input)

    model = settings.effective_ai_model.strip() or "gemini-2.5-flash"
    endpoint = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent"
    )
    prompt = (
        "Convert the following task note into a concise JSON object with keys "
        '"title" (max 120 chars) and "description" (string or null). '
        "Return only valid JSON.\n\n"
        f"Task note: {raw_input}"
    )

    try:
        async with httpx.AsyncClient(timeout=LLM_TIMEOUT_SECONDS) as client:
            response = await client.post(
                endpoint,
                params={"key": api_key},
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {
                        "responseMimeType": "application/json",
                        "temperature": 0.1,
                    },
                },
            )
            response.raise_for_status()
            payload = response.json()
            text_out = payload["candidates"][0]["content"]["parts"][0]["text"]
            parsed = _LLMTaskPayload.model_validate(json.loads(text_out))
            title = parsed.title.strip()[:255]
            if not title:
                return heuristic_normalize_task(raw_input)
            description = parsed.description.strip() if parsed.description else None
            return TaskEnhanceResponse(
                title=title,
                description=description or None,
                raw_input=raw_input,
                ai_enhanced=True,
            )
    except (
        httpx.HTTPError,
        KeyError,
        IndexError,
        TypeError,
        json.JSONDecodeError,
        ValidationError,
    ) as exc:
        logger.warning(
            "AI task enhancement failed, using heuristic fallback: %s",
            type(exc).__name__,
        )
        return heuristic_normalize_task(raw_input)
