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
    r"^(?:please\s+|i\s+need\s+to\s+|need\s+to\s+|i\s+have\s+to\s+|have\s+to\s+|"
    r"remember\s+to\s+|make\s+sure\s+to\s+|todo:\s*|task:\s*)",
    re.IGNORECASE,
)
_CLAUSE_SPLIT_RE = re.compile(
    r"\s*(?:\.\s+|\n+|;\s+|\s+-\s+|\s+and\s+then\s+|\s+then\s+|"
    r"\s+so\s+that\s+|\s+because\s+|:\s+)\s*",
    re.IGNORECASE,
)
_DEADLINE_RE = re.compile(
    r"\b(today|tomorrow|tonight|eod|end\s+of\s+day|asap|urgent|"
    r"by\s+(?:mon|tue|wed|thu|fri|sat|sun)\w*|this\s+(?:week|sprint|afternoon|morning))\b",
    re.IGNORECASE,
)
_PREPOSITION_TARGET_RE = re.compile(
    r"\b(?:with|about|on|for|regarding|to)\s+([a-zA-Z0-9_.\-\s]{2,40})",
    re.IGNORECASE,
)

_BUG_WORDS = frozenset(
    {
        "fix", "bug", "error", "crash", "broken", "issue",
        "debug", "fail", "failing", "500", "404", "401",
    }
)
_MEETING_WORDS = frozenset(
    {"call", "meet", "meeting", "sync", "follow", "ping", "email", "message", "schedule", "chat"}
)
_DESIGN_WORDS = frozenset(
    {
        "design", "designer", "wireframe", "wireframes", "figma",
        "ui", "ux", "layout", "mockup", "prototype",
    }
)
_CODE_WORDS = frozenset(
    {
        "api", "endpoint", "refactor", "migrate", "schema",
        "pr", "review", "auth", "deploy", "test", "tests",
    }
)
_DEMO_DOC_WORDS = frozenset(
    {"demo", "presentation", "slides", "doc", "docs", "readme", "spec", "report", "write"}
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


def _infer_domain_checklist(tokens: set[str], subject: str, deadline: str | None) -> str:
    """Build a domain-specific actionable description from linguistic cues."""
    steps: list[str] = []

    if tokens & _BUG_WORDS:
        steps = [
            (
                f"Reproduce the {subject} issue and inspect logs/network traces "
                "to isolate the root cause."
            ),
            "Implement the fix and verify edge cases with a regression test.",
        ]
    elif tokens & _MEETING_WORDS:
        steps = [
            f"Prepare key talking points and open questions for {subject}.",
            "Align on decisions, owners, and concrete next steps after the conversation.",
        ]
    elif tokens & _DESIGN_WORDS:
        steps = [
            f"Review {subject} for visual hierarchy, spacing, and responsive states.",
            "Confirm final component specs and handoff details.",
        ]
    elif tokens & _DEMO_DOC_WORDS:
        if "demo" in tokens or "presentation" in tokens or "slides" in tokens:
            steps = [
                f"Outline the {subject} walkthrough flow and prepare the environment/test data.",
                "Run a quick end-to-end dry run to verify zero blockers before presenting.",
            ]
        else:
            steps = [
                f"Draft {subject} with clear structure, examples, and accurate technical details.",
                "Review for clarity and completeness before publishing.",
            ]
    elif tokens & _CODE_WORDS:
        steps = [
            f"Scope changes for {subject}, checking API contracts and edge cases.",
            "Verify with automated tests and static checks before merging.",
        ]
    else:
        steps = [
            f"Break down {subject} into concrete execution steps and identify any dependencies.",
            "Verify output meets requirements before marking complete.",
        ]

    if deadline:
        steps.append(f"Target timeframe: {deadline}.")

    return "\n".join(f"• {s}" for s in steps)


def heuristic_normalize_task(raw_input: str) -> TaskEnhanceResponse:
    """Intelligent local NLP engine converting rough notes into title + checklist."""
    normalized_lines = [line.strip() for line in raw_input.splitlines() if line.strip()]
    collapsed = re.sub(r"\s+", " ", " ".join(normalized_lines)).strip()
    if not collapsed:
        return TaskEnhanceResponse(
            title="Untitled task",
            description="• Define scope and concrete next steps.",
            raw_input=raw_input,
            enhanced_by_ai=False,
        )

    cleaned = _FILLER_PREFIX_RE.sub("", collapsed).strip() or collapsed
    clauses = [c.strip(" .;") for c in _CLAUSE_SPLIT_RE.split(cleaned) if c.strip(" .;")]
    if not clauses:
        clauses = [cleaned]

    first_clause = clauses[0]
    tokens = {tok.lower() for tok in re.findall(r"[a-zA-Z0-9]+", cleaned)}
    deadline_match = _DEADLINE_RE.search(cleaned)
    deadline = deadline_match.group(1) if deadline_match else None

    # Expand ultra-short single-word inputs into crisp imperative titles
    if len(first_clause.split()) == 1:
        word = first_clause.lower()
        if word == "demo":
            candidate_title = "Prepare and rehearse product demo"
        elif word in _BUG_WORDS:
            candidate_title = f"Investigate and {word} reported issue"
        elif word in _DESIGN_WORDS:
            candidate_title = f"Review {word} assets and feedback"
        else:
            candidate_title = _capitalize_first(first_clause)
    else:
        candidate_title = _capitalize_first(first_clause)

    if len(candidate_title) > 90:
        candidate_title = candidate_title[:87].rstrip() + "..."

    if len(clauses) > 1:
        rest = [_capitalize_first(c) for c in clauses[1:]]
        description = "\n".join(f"• {item}" for item in rest)
        if deadline:
            description += f"\n• Target timeframe: {deadline}."
    else:
        target_match = _PREPOSITION_TARGET_RE.search(cleaned)
        subject = (
            target_match.group(1).strip(" .;")
            if target_match
            else candidate_title.lower()
        )
        description = _infer_domain_checklist(tokens, subject, deadline)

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
        "You are a senior product manager drafting a task in Linear. "
        "Extract intent, target person/artifact, and concrete acceptance criteria "
        "from the rough note below. Return ONLY valid JSON with keys "
        '"title" (crisp imperative title, max 80 chars) and '
        '"description" (actionable 1-2 sentence summary or 2-3 bullet points).\n\n'
        f"Note: {raw_input}"
    )
    async with httpx.AsyncClient(timeout=LLM_TIMEOUT_SECONDS) as client:
        response = await client.post(
            endpoint,
            headers={"x-goog-api-key": api_key},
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
        "You are a senior product manager drafting a task in Linear. "
        "Extract intent, target person/artifact, and concrete acceptance criteria "
        "from the rough note below. Return ONLY valid JSON with keys "
        '"title" (crisp imperative title, max 80 chars) and '
        '"description" (actionable 1-2 sentence summary or 2-3 bullet points).\n\n'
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
    """Enhance raw task text via Gemini/OpenAI (5s timeout) or intelligent local NLP."""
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
            "AI task enhancement failed, using local NLP engine: %s",
            type(exc).__name__,
        )
        return heuristic_normalize_task(raw_input)
