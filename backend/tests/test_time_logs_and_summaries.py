from datetime import UTC, datetime, timedelta
from uuid import UUID

from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.time_log import TimeLog


async def _register(
    client: AsyncClient,
    email: str,
    timezone: str = "UTC",
) -> tuple[str, UUID]:
    res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "timezone": timezone,
        },
    )
    assert res.status_code == 201
    return res.cookies["csrf_token"], UUID(res.json()["id"])


async def _create_task(client: AsyncClient, csrf: str, title: str) -> UUID:
    res = await client.post(
        "/api/v1/tasks",
        json={"title": title},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 201
    return UUID(res.json()["id"])


async def test_timer_start_stop_idempotency_conflict_and_history(
    client: AsyncClient,
) -> None:
    csrf, _ = await _register(client, "timerlife@example.com")
    headers = {"X-CSRF-Token": csrf}

    task1_id = await _create_task(client, csrf, "Task One")
    task2_id = await _create_task(client, csrf, "Task Two")

    # Initially no active timer
    active_none = await client.get("/api/v1/time-logs/active")
    assert active_none.status_code == 200
    assert active_none.json() is None

    # Start timer on task1 -> 201 Created, task1 transitions pending -> in_progress
    start1 = await client.post(f"/api/v1/tasks/{task1_id}/timer/start", headers=headers)
    assert start1.status_code == 201
    log1_id = start1.json()["id"]
    assert start1.json()["ended_at"] is None
    assert start1.json()["duration_seconds"] is None

    task1_detail = await client.get(f"/api/v1/tasks/{task1_id}")
    assert task1_detail.json()["status"] == "in_progress"

    # Duplicate start on same task1 -> 200 OK idempotent
    start1_dup = await client.post(f"/api/v1/tasks/{task1_id}/timer/start", headers=headers)
    assert start1_dup.status_code == 200
    assert start1_dup.json()["id"] == log1_id

    # Start on different task2 without switch=true -> 409 Conflict
    conflict = await client.post(f"/api/v1/tasks/{task2_id}/timer/start", headers=headers)
    assert conflict.status_code == 409

    # GET /api/v1/time-logs/active returns active session + server_now
    active_res = await client.get("/api/v1/time-logs/active")
    assert active_res.status_code == 200
    active_data = active_res.json()
    assert active_data["id"] == log1_id
    assert active_data["task_id"] == str(task1_id)
    assert "started_at" in active_data
    assert "server_now" in active_data

    # Stop task1 timer -> 200 OK with duration_seconds
    stop1 = await client.post(f"/api/v1/tasks/{task1_id}/timer/stop", headers=headers)
    assert stop1.status_code == 200
    assert stop1.json()["ended_at"] is not None
    assert stop1.json()["duration_seconds"] is not None

    # Repeated stop -> 409 Conflict
    stop1_again = await client.post(f"/api/v1/tasks/{task1_id}/timer/stop", headers=headers)
    assert stop1_again.status_code == 409

    # Start task2, then stop with mark_completed=true -> task2 transitions to completed
    start2 = await client.post(f"/api/v1/tasks/{task2_id}/timer/start", headers=headers)
    assert start2.status_code == 201
    stop_active = await client.post(
        "/api/v1/time-logs/active/stop",
        json={"mark_completed": True},
        headers=headers,
    )
    assert stop_active.status_code == 200
    assert stop_active.json()["task_id"] == str(task2_id)
    task2_detail = await client.get(f"/api/v1/tasks/{task2_id}")
    assert task2_detail.json()["status"] == "completed"

    # Soft-delete task1 and verify /api/v1/time-logs still shows task1 with task_deleted=True
    del_res = await client.delete(f"/api/v1/tasks/{task1_id}", headers=headers)
    assert del_res.status_code == 204

    logs_res = await client.get("/api/v1/time-logs")
    assert logs_res.status_code == 200
    assert logs_res.json()["total"] == 2
    by_task = {item["task_id"]: item for item in logs_res.json()["items"]}
    assert by_task[str(task1_id)]["task_deleted"] is True
    assert by_task[str(task1_id)]["task_title"] == "Task One"
    assert by_task[str(task2_id)]["task_deleted"] is False

    export_res = await client.get("/api/v1/time-logs/export")
    assert export_res.status_code == 200
    assert "text/csv" in export_res.headers["content-type"]
    assert "task_title,task_deleted,started_at,ended_at,duration_seconds" in export_res.text
    assert "Task One" in export_res.text


async def test_cross_user_timer_isolation(client: AsyncClient) -> None:
    csrf_a, _ = await _register(client, "timera@example.com")
    task_a_id = await _create_task(client, csrf_a, "Owner A Task")

    csrf_b, _ = await _register(client, "timerb@example.com")
    headers_b = {"X-CSRF-Token": csrf_b}

    start_b = await client.post(f"/api/v1/tasks/{task_a_id}/timer/start", headers=headers_b)
    assert start_b.status_code == 404

    stop_b = await client.post(f"/api/v1/tasks/{task_a_id}/timer/stop", headers=headers_b)
    assert stop_b.status_code == 404


async def test_daily_summary_midnight_crossing_and_timezones(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    # User in Asia/Kolkata (UTC+05:30)
    # 2026-11-10 23:30:00 IST == 2026-11-10 18:00:00 UTC
    # 2026-11-11 01:00:00 IST == 2026-11-10 19:30:00 UTC
    csrf_ist, user_ist = await _register(client, "ist@example.com", timezone="Asia/Kolkata")
    task_ist = await _create_task(client, csrf_ist, "Midnight IST Task")

    db_session.add(
        TimeLog(
            user_id=user_ist,
            task_id=task_ist,
            started_at=datetime(2026, 11, 10, 18, 0, 0, tzinfo=UTC),
            ended_at=datetime(2026, 11, 10, 19, 30, 0, tzinfo=UTC),
        )
    )
    await db_session.commit()

    day1 = await client.get("/api/v1/summaries/daily", params={"date": "2026-11-10"})
    assert day1.status_code == 200
    d1 = day1.json()
    assert d1["timezone"] == "Asia/Kolkata"
    assert d1["total_tracked_seconds"] == 1800  # 30 minutes before midnight IST
    assert d1["distinct_tasks_worked_count"] == 1
    assert d1["per_task_breakdown"][0]["tracked_seconds_today"] == 1800

    day2 = await client.get("/api/v1/summaries/daily", params={"date": "2026-11-11"})
    assert day2.status_code == 200
    d2 = day2.json()
    assert d2["total_tracked_seconds"] == 3600  # 60 minutes after midnight IST
    assert d2["distinct_tasks_worked_count"] == 1

    # User in America/New_York (UTC-05:00 in mid-November)
    # 2026-11-10 22:00:00 EST == 2026-11-11 03:00:00 UTC
    # 2026-11-10 23:00:00 EST == 2026-11-11 04:00:00 UTC
    csrf_ny, user_ny = await _register(client, "ny@example.com", timezone="America/New_York")
    task_ny = await _create_task(client, csrf_ny, "Evening NY Task")

    start_ny = datetime(2026, 11, 11, 3, 0, 0, tzinfo=UTC)
    db_session.add(
        TimeLog(
            user_id=user_ny,
            task_id=task_ny,
            started_at=start_ny,
            ended_at=start_ny + timedelta(hours=1),
        )
    )
    await db_session.commit()

    ny_day = await client.get("/api/v1/summaries/daily", params={"date": "2026-11-10"})
    assert ny_day.status_code == 200
    assert ny_day.json()["timezone"] == "America/New_York"
    assert ny_day.json()["total_tracked_seconds"] == 3600

    ny_next = await client.get("/api/v1/summaries/daily", params={"date": "2026-11-11"})
    assert ny_next.status_code == 200
    assert ny_next.json()["total_tracked_seconds"] == 0


async def test_daily_summary_empty_dataset(client: AsyncClient) -> None:
    await _register(client, "empty@example.com", timezone="UTC")
    res = await client.get("/api/v1/summaries/daily", params={"date": "2026-11-27"})
    assert res.status_code == 200
    data = res.json()
    assert data["total_tracked_seconds"] == 0
    assert data["distinct_tasks_worked_count"] == 0
    assert data["task_counts"] == {"pending": 0, "in_progress": 0, "completed": 0}
    assert data["per_task_breakdown"] == []
    assert data["recent_activity"] == []


async def test_time_log_search_sort_and_total_duration(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    csrf, user_id = await _register(client, "timelog-filter@example.com", timezone="UTC")
    headers = {"X-CSRF-Token": csrf}

    t1 = (
        await client.post("/api/v1/tasks", json={"title": "Design Review"}, headers=headers)
    ).json()
    t2 = (
        await client.post("/api/v1/tasks", json={"title": "Backend Refactor"}, headers=headers)
    ).json()

    base = datetime(2026, 11, 20, 10, 0, tzinfo=UTC)
    db_session.add_all(
        [
            TimeLog(
                user_id=user_id,
                task_id=UUID(t1["id"]),
                started_at=base,
                ended_at=base + timedelta(minutes=15),
            ),
            TimeLog(
                user_id=user_id,
                task_id=UUID(t2["id"]),
                started_at=base + timedelta(hours=1),
                ended_at=base + timedelta(hours=1, minutes=45),
            ),
        ]
    )
    await db_session.commit()

    # Sort by duration desc -> Backend Refactor (2700s) then Design Review (900s)
    sorted_res = await client.get(
        "/api/v1/time-logs", params={"sort_by": "duration", "order": "desc"}
    )
    assert sorted_res.status_code == 200
    s_data = sorted_res.json()
    assert s_data["total"] == 2
    assert s_data["total_duration_seconds"] == 3600
    assert [item["task_title"] for item in s_data["items"]] == [
        "Backend Refactor",
        "Design Review",
    ]

    # Search by task title
    search_res = await client.get("/api/v1/time-logs", params={"search": "design"})
    assert search_res.status_code == 200
    f_data = search_res.json()
    assert f_data["total"] == 1
    assert f_data["total_duration_seconds"] == 900
    assert f_data["items"][0]["task_title"] == "Design Review"
