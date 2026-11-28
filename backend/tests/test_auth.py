from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import verify_password
from app.models.user import User


async def test_register_success_sets_cookies_and_argon2id_hash(
    client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    response = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "User@Example.com",
            "password": "StrongPassword123!",
            "timezone": "Asia/Kolkata",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "user@example.com"
    assert data["timezone"] == "Asia/Kolkata"
    assert "password" not in data
    assert "password_hash" not in data

    assert "access_token" in response.cookies
    assert "csrf_token" in response.cookies

    result = await db_session.execute(
        select(User).where(User.email == "user@example.com")
    )
    user = result.scalar_one()
    assert user.password_hash.startswith("$argon2id$")
    assert verify_password("StrongPassword123!", user.password_hash)


async def test_register_duplicate_email_returns_409(client: AsyncClient) -> None:
    payload = {
        "email": "dup@example.com",
        "password": "StrongPassword123!",
        "timezone": "UTC",
    }
    first = await client.post("/api/v1/auth/register", json=payload)
    assert first.status_code == 201

    second = await client.post(
        "/api/v1/auth/register",
        json={**payload, "email": "DUP@example.com"},
    )
    assert second.status_code == 409


async def test_register_invalid_timezone_returns_422(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "badtz@example.com",
            "password": "StrongPassword123!",
            "timezone": "Mars/Olympus_Mons",
        },
    )
    assert response.status_code == 422


async def test_login_invalid_credentials_returns_401(client: AsyncClient) -> None:
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "login@example.com",
            "password": "CorrectPassword123!",
        },
    )

    bad_password = await client.post(
        "/api/v1/auth/login",
        json={"email": "login@example.com", "password": "WrongPassword!"},
    )
    assert bad_password.status_code == 401

    unknown_email = await client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@example.com", "password": "CorrectPassword123!"},
    )
    assert unknown_email.status_code == 401


async def test_protected_me_requires_auth_and_returns_user(client: AsyncClient) -> None:
    unauthenticated = await client.get("/api/v1/auth/me")
    assert unauthenticated.status_code == 401

    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "me@example.com",
            "password": "StrongPassword123!",
            "timezone": "America/New_York",
        },
    )
    assert reg.status_code == 201

    me_res = await client.get("/api/v1/auth/me")
    assert me_res.status_code == 200
    body = me_res.json()
    assert body["email"] == "me@example.com"
    assert body["timezone"] == "America/New_York"
    assert "password_hash" not in body


async def test_csrf_enforced_on_mutations_and_timezone_update(
    client: AsyncClient,
) -> None:
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "csrf@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert reg.status_code == 201
    csrf_token = reg.cookies["csrf_token"]

    missing_csrf = await client.patch(
        "/api/v1/users/me",
        json={"timezone": "Europe/London"},
    )
    assert missing_csrf.status_code == 403

    invalid_csrf = await client.patch(
        "/api/v1/users/me",
        json={"timezone": "Europe/London"},
        headers={"X-CSRF-Token": "wrong-token"},
    )
    assert invalid_csrf.status_code == 403

    valid_update = await client.patch(
        "/api/v1/users/me",
        json={
            "timezone": "Europe/London",
            "daily_focus_target_minutes": 300,
            "auto_complete_on_stop": True,
            "idle_reminder_enabled": True,
        },
        headers={"X-CSRF-Token": csrf_token},
    )
    assert valid_update.status_code == 200
    assert valid_update.json()["timezone"] == "Europe/London"
    assert valid_update.json()["daily_focus_target_minutes"] == 300
    assert valid_update.json()["auto_complete_on_stop"] is True
    assert valid_update.json()["idle_reminder_enabled"] is True

    bad_pw = await client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "WrongPassword!", "new_password": "NewPassword123!"},
        headers={"X-CSRF-Token": csrf_token},
    )
    assert bad_pw.status_code == 400

    good_pw = await client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "StrongPassword123!", "new_password": "NewPassword123!"},
        headers={"X-CSRF-Token": csrf_token},
    )
    assert good_pw.status_code == 204

    logout_no_csrf = await client.post("/api/v1/auth/logout")
    assert logout_no_csrf.status_code == 403

    logout_ok = await client.post(
        "/api/v1/auth/logout",
        headers={"X-CSRF-Token": csrf_token},
    )
    assert logout_ok.status_code == 204

    after_logout = await client.get("/api/v1/auth/me")
    assert after_logout.status_code == 401
