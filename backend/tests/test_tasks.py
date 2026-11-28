from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, patch
from uuid import UUID

import httpx
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.time_log import TimeLog


async def _register_and_get_csrf(client: AsyncClient, email: str) -> tuple[str, UUID]:
    res = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "StrongPassword123!", "timezone": "UTC"},
    )
    assert res.status_code == 201
    return res.cookies["csrf_token"], UUID(res.json()["id"])


async def test_task_crud_and_status_transitions(client: AsyncClient) -> None:
    csrf, _ = await _register_and_get_csrf(client, "crud@example.com")
    headers = {"X-CSRF-Token": csrf}

    # Create using raw_input only -> stores raw_input verbatim, defaults status=pending
    create_res = await client.post(
        "/api/v1/tasks",
        json={"raw_input": "Draft architecture doc. Include DB constraints."},
        headers=headers,
    )
    assert create_res.status_code == 201
    task = create_res.json()
    task_id = task["id"]
    assert task["title"] == "Draft architecture doc"
    assert task["description"] == "• Include DB constraints"
    assert task["raw_input"] == "Draft architecture doc. Include DB constraints."
    assert task["status"] == "pending"
    assert task["total_tracked_seconds"] == 0
    assert task["has_active_timer"] is False

    # Get by ID
    get_res = await client.get(f"/api/v1/tasks/{task_id}")
    assert get_res.status_code == 200
    assert get_res.json()["id"] == task_id

    # Transition pending -> in_progress -> completed
    patch_in_progress = await client.patch(
        f"/api/v1/tasks/{task_id}",
        json={"status": "in_progress", "title": "Write architecture doc"},
        headers=headers,
    )
    assert patch_in_progress.status_code == 200
    assert patch_in_progress.json()["status"] == "in_progress"
    assert patch_in_progress.json()["title"] == "Write architecture doc"

    patch_completed = await client.patch(
        f"/api/v1/tasks/{task_id}",
        json={"status": "completed"},
        headers=headers,
    )
    assert patch_completed.status_code == 200
    assert patch_completed.json()["status"] == "completed"


async def test_task_search_filter_sort_and_pagination(client: AsyncClient) -> None:
    csrf, _ = await _register_and_get_csrf(client, "search@example.com")
    headers = {"X-CSRF-Token": csrf}

    await client.post(
        "/api/v1/tasks",
        json={"title": "Alpha API", "description": "FastAPI endpoints", "status": "pending"},
        headers=headers,
    )
    await client.post(
        "/api/v1/tasks",
        json={"title": "Beta UI", "description": "Next.js dashboard", "status": "in_progress"},
        headers=headers,
    )
    await client.post(
        "/api/v1/tasks",
        json={"title": "Gamma Tests", "description": "Pytest coverage", "status": "completed"},
        headers=headers,
    )

    # Filter by status
    filtered = await client.get("/api/v1/tasks", params={"status": "in_progress"})
    assert filtered.status_code == 200
    assert filtered.json()["total"] == 1
    assert filtered.json()["items"][0]["title"] == "Beta UI"

    # Case-insensitive search on title/description
    searched = await client.get("/api/v1/tasks", params={"search": "fastapi"})
    assert searched.status_code == 200
    assert searched.json()["total"] == 1
    assert searched.json()["items"][0]["title"] == "Alpha API"

    # Pagination + sort_by
    page1 = await client.get(
        "/api/v1/tasks",
        params={"sort_by": "status", "order": "asc", "limit": 2, "offset": 0},
    )
    assert page1.status_code == 200
    assert page1.json()["total"] == 3
    assert len(page1.json()["items"]) == 2

    page2 = await client.get(
        "/api/v1/tasks",
        params={"sort_by": "status", "order": "asc", "limit": 2, "offset": 2},
    )
    assert page2.status_code == 200
    assert len(page2.json()["items"]) == 1


async def test_task_cross_user_isolation_returns_404(client: AsyncClient) -> None:
    csrf_a, _ = await _register_and_get_csrf(client, "usera@example.com")
    create_res = await client.post(
        "/api/v1/tasks",
        json={"title": "Private Task A"},
        headers={"X-CSRF-Token": csrf_a},
    )
    assert create_res.status_code == 201
    task_id = create_res.json()["id"]

    # Register User B (overwrites client cookies to User B)
    csrf_b, _ = await _register_and_get_csrf(client, "userb@example.com")
    headers_b = {"X-CSRF-Token": csrf_b}

    assert (await client.get(f"/api/v1/tasks/{task_id}")).status_code == 404
    assert (
        await client.patch(
            f"/api/v1/tasks/{task_id}",
            json={"title": "Stolen"},
            headers=headers_b,
        )
    ).status_code == 404
    assert (
        await client.delete(f"/api/v1/tasks/{task_id}", headers=headers_b)
    ).status_code == 404


async def test_hard_delete_removes_task_and_time_logs(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    csrf, user_id = await _register_and_get_csrf(client, "softdel@example.com")
    headers = {"X-CSRF-Token": csrf}

    create_res = await client.post(
        "/api/v1/tasks",
        json={"title": "Tracked Task"},
        headers=headers,
    )
    assert create_res.status_code == 201
    task_id = UUID(create_res.json()["id"])

    now = datetime.now(UTC)
    completed_log = TimeLog(
        user_id=user_id,
        task_id=task_id,
        started_at=now - timedelta(minutes=30),
        ended_at=now - timedelta(minutes=10),
    )
    active_log = TimeLog(
        user_id=user_id,
        task_id=task_id,
        started_at=now - timedelta(minutes=5),
        ended_at=None,
    )
    db_session.add_all([completed_log, active_log])
    await db_session.commit()

    # List should reflect 1200s tracked + active timer
    list_res = await client.get("/api/v1/tasks")
    assert list_res.status_code == 200
    item = list_res.json()["items"][0]
    assert item["total_tracked_seconds"] == 1200
    assert item["has_active_timer"] is True

    # Hard delete
    del_res = await client.delete(f"/api/v1/tasks/{task_id}", headers=headers)
    assert del_res.status_code == 204

    # Task and its time logs are permanently removed from API and DB
    assert (await client.get(f"/api/v1/tasks/{task_id}")).status_code == 404
    assert (await client.get("/api/v1/tasks")).json()["total"] == 0
    assert (await client.get("/api/v1/time-logs")).json()["total"] == 0
    today_str = now.date().isoformat()
    summary_res = await client.get("/api/v1/summaries/daily", params={"date": today_str})
    assert summary_res.status_code == 200
    assert summary_res.json()["total_tracked_seconds"] == 0
    assert summary_res.json()["per_task_breakdown"] == []

    db_session.expire_all()
    logs_res = await db_session.execute(
        select(TimeLog).where(TimeLog.task_id == task_id)
    )
    assert list(logs_res.scalars().all()) == []


async def test_enhance_task_fallback_and_mocked_ai_success(
    client: AsyncClient,
) -> None:
    csrf, _ = await _register_and_get_csrf(client, "enhance@example.com")
    headers = {"X-CSRF-Token": csrf}

    # 0. Too short (< 2 chars) -> 422 validation
    short_res = await client.post(
        "/api/v1/tasks/enhance",
        json={"raw_input": "a"},
        headers=headers,
    )
    assert short_res.status_code == 422

    # 1. Unset API key -> intelligent local NLP fallback (domain-specific, no boilerplate)
    fallback_res = await client.post(
        "/api/v1/tasks/enhance",
        json={"raw_input": "fix login bug"},
        headers=headers,
    )
    assert fallback_res.status_code == 200
    fb_data = fallback_res.json()
    assert fb_data["enhanced_by_ai"] is False
    assert fb_data["title"] == "Fix login bug"
    assert "Reproduce" in fb_data["description"]
    assert fb_data["raw_input"] == "fix login bug"

    demo_res = await client.post(
        "/api/v1/tasks/enhance",
        json={"raw_input": "demo"},
        headers=headers,
    )
    assert demo_res.status_code == 200
    assert demo_res.json()["title"] == "Prepare and rehearse product demo"

    call_res = await client.post(
        "/api/v1/tasks/enhance",
        json={"raw_input": "call rahul about api"},
        headers=headers,
    )
    assert call_res.status_code == 200
    assert "talking points" in call_res.json()["description"].lower()

    # 2. Mocked AI success
    mock_response = httpx.Response(
        status_code=200,
        json={
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": (
                                    '{"title": "Refactor Auth Middleware", '
                                    '"description": "Verify double-submit CSRF tokens."}'
                                )
                            }
                        ]
                    }
                }
            ]
        },
        request=httpx.Request("POST", "https://generativelanguage.googleapis.com/test"),
    )

    mock_client = AsyncMock()
    mock_client.post = AsyncMock(return_value=mock_response)
    mock_client.__aenter__ = AsyncMock(return_value=mock_client)
    mock_client.__aexit__ = AsyncMock(return_value=False)

    with (
        patch.object(get_settings(), "ai_api_key", "fake-test-key"),
        patch(
            "app.services.ai_service.httpx.AsyncClient",
            return_value=mock_client,
        ),
    ):
        ai_res = await client.post(
            "/api/v1/tasks/enhance",
            json={"raw_input": "refactor auth middleware"},
            headers=headers,
        )
    assert ai_res.status_code == 200
    ai_data = ai_res.json()
    assert ai_data["enhanced_by_ai"] is True
    assert ai_data["title"] == "Refactor Auth Middleware"
    assert ai_data["description"] == "Verify double-submit CSRF tokens."
    assert ai_data["raw_input"] == "refactor auth middleware"

    # 3. Mocked AI timeout/failure -> graceful heuristic fallback (200, never 500)
    timeout_client = AsyncMock()
    timeout_client.post = AsyncMock(
        side_effect=httpx.ReadTimeout("Upstream timed out")
    )
    timeout_client.__aenter__ = AsyncMock(return_value=timeout_client)
    timeout_client.__aexit__ = AsyncMock(return_value=False)

    with (
        patch.object(get_settings(), "ai_api_key", "fake-test-key"),
        patch(
            "app.services.ai_service.httpx.AsyncClient",
            return_value=timeout_client,
        ),
    ):
        timeout_res = await client.post(
            "/api/v1/tasks/enhance",
            json={"raw_input": "Deploy staging build"},
            headers=headers,
        )
    assert timeout_res.status_code == 200
    assert timeout_res.json()["enhanced_by_ai"] is False
    assert timeout_res.json()["title"] == "Deploy staging build"


async def test_task_sorting_by_title_and_tracked_time(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    from datetime import UTC, datetime, timedelta
    from uuid import UUID

    from app.models.time_log import TimeLog

    csrf, user_id = await _register_and_get_csrf(client, "task-sort@example.com")
    headers = {"X-CSRF-Token": csrf}

    t_b = (
        await client.post("/api/v1/tasks", json={"title": "Beta Task"}, headers=headers)
    ).json()
    t_a = (
        await client.post("/api/v1/tasks", json={"title": "alpha task"}, headers=headers)
    ).json()

    now = datetime.now(UTC)
    db_session.add(
        TimeLog(
            user_id=user_id,
            task_id=UUID(t_b["id"]),
            started_at=now - timedelta(minutes=30),
            ended_at=now,
        )
    )
    await db_session.commit()

    by_title = await client.get("/api/v1/tasks", params={"sort_by": "title", "order": "asc"})
    assert by_title.status_code == 200
    titles = [item["title"] for item in by_title.json()["items"]]
    assert titles == ["alpha task", "Beta Task"]

    by_tracked = await client.get(
        "/api/v1/tasks", params={"sort_by": "total_tracked_seconds", "order": "desc"}
    )
    assert by_tracked.status_code == 200
    tracked_ids = [item["id"] for item in by_tracked.json()["items"]]
    assert tracked_ids == [t_b["id"], t_a["id"]]
