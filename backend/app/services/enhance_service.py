import json
import logging
import re

import httpx
from pydantic import BaseModel, ValidationError

from app.core.config import get_settings
from app.schemas.task import TaskEnhanceResponse

logger = logging.getLogger(__name__)

LLM_TIMEOUT_SECONDS = 5.0

_FILLER_PREFIX_RE = re.compile(
    r"^(?:please\s+|i\s+need\s+to\s+|need\s+to\s+|i\s+have\s+to\s+|have\s+to\s+|remember\s+to\s+|todo:\s*|task:\s*)",
    re.IGNORECASE,
)
_CLAUSE_SPLIT_RE = re.compile(
    r"\s*(?:\.\s+|\n+|;\s+|\s+-\s+|\s+and\s+then\s+|\s+then\s+|\s+so\s+that\s+|\s+because\s+|:\s+)\s*",
    re.IGNORECASE,
)


class _LLMTaskPayload(BaseModel):
    title: str
    description: str | None = None


def _capitalize_first(text: str) -> str:
    if not text:
        return text
    return text[0].upper() + text[1:]


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def heuristic_normalize_task(raw_input: str) -> TaskEnhanceResponse:
    """Deterministically extract an imperative title and actionable description."""
    normalized_lines = [line.strip() for line in raw_input.splitlines() if line.strip()]
    collapsed = re.sub(r"\s+", " ", " ".join(normalized_lines)).strip()
    if not collapsed:
        return TaskEnhanceResponse(
            title="Untitled task",
            description="Define scope, deliverables, and next steps for this task.",
            raw_input=raw_input,
            enhanced_by_ai=False,
        )

    cleaned = _FILLER_PREFIX_RE.sub("", collapsed).strip() or collapsed
    clauses = [c.strip(" .;") for c in _CLAUSE_SPLIT_RE.split(cleaned) if c.strip(" .;")]
    if not clauses:
        clauses = [cleaned]

    candidate_title = _capitalize_first(clauses[0])
    if len(candidate_title) > 90:
        candidate_title = candidate_title[:87].rstrip() + "..."

    if len(clauses) > 1:
        rest = [_capitalize_first(c) for c in clauses[1:]]
        description = "Action items:\n" + "\n".join(f"• {item}" for item in rest)
    else:
        description = (
            f"Complete \"{candidate_title}\" and confirm all required follow-ups "
            "or deliverables are documented."
        )

    return TaskEnhanceResponse(
        title=candidate_title,
        description=description,
        raw_input=raw_input,
        enhanced_by_ai=False,
    )


async def _call_gemini(raw_input: str, api_key: str, model: str) -> _LLMTaskPayload:
    endpoint = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent"
    )
    prompt = (
        "Convert the following rough task note into a crisp imperative Title "
        "(max 80 chars) and an actionable 1-2 sentence Description. "
        'Return ONLY valid JSON with keys "title" and "description".\n\n'
        f"Note: {raw_input}"
    )
    async with httpx.AsyncClient(timeout=LLM_TIMEOUT_SECONDS) as client:
        response = await client.post(
            endpoint,
            params={"key": api_key},
            json={
                "contents": [{"parts": [{"text": prompt}]}],
                "generationConfig": {
                    "responseMimeType": "application/json",
                    "temperature": 0.2,
                },
            },
        )
        response.raise_for_status()
        payload = response.json()
        text_out = payload["candidates"][0]["content"]["parts"][0]["text"]
        return _LLMTaskPayload.model_validate(json.loads(_strip_json_fences(text_out)))


async def _call_openai(raw_input: str, api_key: str, model: str) -> _LLMTaskPayload:
    prompt = (
        "Convert the following rough task note into a crisp imperative Title "
        "(max 80 chars) and an actionable 1-2 sentence Description. "
        'Return ONLY valid JSON with keys "title" and "description".\n\n'
        f"Note: {raw_input}"
    )
    async with httpx.AsyncClient(timeout=LLM_TIMEOUT_SECONDS) as client:
        response = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {api_key}"},
            json={
                "model": model,
                "response_format": {"type": "json_object"},
                "temperature": 0.2,
                "messages": [{"role": "user", "content": prompt}],
            },
        )
        response.raise_for_status()
        payload = response.json()
        text_out = payload["choices"][0]["message"]["content"]
        return _LLMTaskPayload.model_validate(json.loads(_strip_json_fences(text_out)))


async def enhance_task_input(raw_input: str) -> TaskEnhanceResponse:
    """Enhance raw task text via Gemini/OpenAI (5s timeout) with deterministic fallback."""
    settings = get_settings()
    gemini_key = settings.effective_gemini_api_key
    openai_key = settings.openai_api_key.strip()

    if not gemini_key and not openai_key:
        return heuristic_normalize_task(raw_input)

    try:
        if gemini_key:
            parsed = await _call_gemini(
                raw_input,
                gemini_key,
                settings.effective_ai_model,
            )
        else:
            parsed = await _call_openai(
                raw_input,
                openai_key,
                settings.openai_model.strip() or "gpt-4o-mini",
            )

        title = parsed.title.strip()[:255]
        if not title:
            return heuristic_normalize_task(raw_input)
        description = (parsed.description or "").strip()
        if not description:
            description = heuristic_normalize_task(raw_input).description
        return TaskEnhanceResponse(
            title=title,
            description=description,
            raw_input=raw_input,
            enhanced_by_ai=True,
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
