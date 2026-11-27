from uuid import UUID

from httpx import AsyncClient


async def test_multi_user_end_to_end_isolation(client: AsyncClient) -> None:
    """Confirm User A cannot read, edit, delete, or time-track User B's resources."""
    # Register User B and create a task + completed time log
    reg_b = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "userb-e2e@example.com",
            "password": "StrongPassword123!",
            "timezone": "UTC",
        },
    )
    assert reg_b.status_code == 201
    csrf_b = reg_b.cookies["csrf_token"]
    headers_b = {"X-CSRF-Token": csrf_b}

    task_b_res = await client.post(
        "/api/v1/tasks",
        json={"title": "User B Confidential Task", "description": "Secret notes"},
        headers=headers_b,
    )
    assert task_b_res.status_code == 201
    task_b_id = UUID(task_b_res.json()["id"])

    start_b = await client.post(
        f"/api/v1/tasks/{task_b_id}/timer/start",
        headers=headers_b,
    )
    assert start_b.status_code == 201
    stop_b = await client.post(
        f"/api/v1/tasks/{task_b_id}/timer/stop",
        headers=headers_b,
    )
    assert stop_b.status_code == 200

    # Register User A (replaces client cookies with User A's session)
    reg_a = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "usera-e2e@example.com",
            "password": "StrongPassword123!",
            "timezone": "UTC",
        },
    )
    assert reg_a.status_code == 201
    csrf_a = reg_a.cookies["csrf_token"]
    headers_a = {"X-CSRF-Token": csrf_a}

    # User A cannot see User B's task in list or detail
    list_a = await client.get("/api/v1/tasks")
    assert list_a.status_code == 200
    assert list_a.json()["total"] == 0

    assert (await client.get(f"/api/v1/tasks/{task_b_id}")).status_code == 404

    # User A cannot edit or delete User B's task
    assert (
        await client.patch(
            f"/api/v1/tasks/{task_b_id}",
            json={"title": "Tampered"},
            headers=headers_a,
        )
    ).status_code == 404
    assert (
        await client.delete(f"/api/v1/tasks/{task_b_id}", headers=headers_a)
    ).status_code == 404

    # User A cannot start or stop timers on User B's task
    assert (
        await client.post(
            f"/api/v1/tasks/{task_b_id}/timer/start",
            headers=headers_a,
        )
    ).status_code == 404
    assert (
        await client.post(
            f"/api/v1/tasks/{task_b_id}/timer/stop",
            headers=headers_a,
        )
    ).status_code == 404

    # User A cannot see User B's time logs or daily summary data
    logs_a = await client.get(
        "/api/v1/time-logs",
        params={"task_id": str(task_b_id)},
    )
    assert logs_a.status_code == 200
    assert logs_a.json()["total"] == 0
    assert logs_a.json()["items"] == []

    summary_a = await client.get("/api/v1/summaries/daily")
    assert summary_a.status_code == 200
    assert summary_a.json()["total_tracked_seconds"] == 0
    assert summary_a.json()["distinct_tasks_worked_count"] == 0
