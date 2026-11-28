from collections.abc import AsyncGenerator
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    decode_access_token,
    generate_csrf_token,
    hash_password,
    verify_csrf_token,
    verify_password,
)
from app.models.task import Task, TaskStatus
from app.models.time_log import TimeLog
from app.models.user import User


@pytest.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    """Provide an isolated database session that rolls back after each test."""
    settings = get_settings()
    db_url = settings.database_url.replace("@localhost:", "@127.0.0.1:")
    engine = create_async_engine(
        db_url,
        pool_pre_ping=True,
        connect_args={"ssl": False},
    )
    async with engine.connect() as conn:
        trans = await conn.begin()
        session_factory = async_sessionmaker(
            bind=conn,
            class_=AsyncSession,
            expire_on_commit=False,
        )
        async with session_factory() as session:
            yield session
        await trans.rollback()
    await engine.dispose()


async def test_citext_email_uniqueness(db_session: AsyncSession) -> None:
    user1 = User(
        email="Alice@Example.com",
        password_hash=hash_password("StrongPass123!"),
        timezone="UTC",
    )
    db_session.add(user1)
    await db_session.flush()

    user2 = User(
        email="alice@example.com",
        password_hash=hash_password("StrongPass123!"),
        timezone="UTC",
    )
    db_session.add(user2)
    with pytest.raises(IntegrityError):
        await db_session.flush()


async def test_partial_unique_index_one_active_timer_per_user(db_session: AsyncSession) -> None:
    user = User(
        email=f"timer-{uuid4()}@example.com",
        password_hash=hash_password("StrongPass123!"),
        timezone="UTC",
    )
    db_session.add(user)
    await db_session.flush()

    task1 = Task(user_id=user.id, title="Task 1", status=TaskStatus.PENDING)
    task2 = Task(user_id=user.id, title="Task 2", status=TaskStatus.PENDING)
    db_session.add_all([task1, task2])
    await db_session.flush()

    now = datetime.now(UTC)
    log1 = TimeLog(user_id=user.id, task_id=task1.id, started_at=now, ended_at=None)
    db_session.add(log1)
    await db_session.flush()

    log2 = TimeLog(user_id=user.id, task_id=task2.id, started_at=now, ended_at=None)
    db_session.add(log2)
    with pytest.raises(IntegrityError):
        await db_session.flush()


async def test_check_constraint_ended_after_started(db_session: AsyncSession) -> None:
    user = User(
        email=f"check-{uuid4()}@example.com",
        password_hash=hash_password("StrongPass123!"),
        timezone="UTC",
    )
    db_session.add(user)
    await db_session.flush()

    task = Task(user_id=user.id, title="Task", status=TaskStatus.PENDING)
    db_session.add(task)
    await db_session.flush()

    now = datetime.now(UTC)
    invalid_log = TimeLog(
        user_id=user.id,
        task_id=task.id,
        started_at=now,
        ended_at=now - timedelta(seconds=10),
    )
    db_session.add(invalid_log)
    with pytest.raises(IntegrityError):
        await db_session.flush()


async def test_time_log_cascade_delete_on_task(db_session: AsyncSession) -> None:
    user = User(
        email=f"cascade-{uuid4()}@example.com",
        password_hash=hash_password("StrongPass123!"),
        timezone="UTC",
    )
    db_session.add(user)
    await db_session.flush()

    task = Task(user_id=user.id, title="Cascade Task", status=TaskStatus.COMPLETED)
    db_session.add(task)
    await db_session.flush()

    now = datetime.now(UTC)
    log = TimeLog(
        user_id=user.id,
        task_id=task.id,
        started_at=now - timedelta(minutes=15),
        ended_at=now,
    )
    db_session.add(log)
    await db_session.flush()

    await db_session.execute(text("DELETE FROM tasks WHERE id = :id"), {"id": task.id})
    remaining = int(
        (
            await db_session.execute(
                text("SELECT count(*) FROM time_logs WHERE task_id = :id"),
                {"id": task.id},
            )
        ).scalar_one()
    )
    assert remaining == 0


def test_security_helpers() -> None:
    hashed = hash_password("MySecretPass99!")
    assert hashed.startswith("$argon2id$")
    assert verify_password("MySecretPass99!", hashed)
    assert not verify_password("WrongPass", hashed)

    uid = uuid4()
    token = create_access_token(uid)
    assert decode_access_token(token) == uid
    assert decode_access_token("invalid.token.value") is None

    csrf = generate_csrf_token()
    assert verify_csrf_token(csrf, csrf)
    assert not verify_csrf_token(csrf, "different")
    assert not verify_csrf_token(None, csrf)
