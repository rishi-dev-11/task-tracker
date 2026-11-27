"""Optional manual CLI seed script for reviewer/demo convenience.

Usage (from backend/):
    python -m scripts.seed_demo
"""

import asyncio
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.core.security import hash_password
from app.db.session import async_session_factory
from app.models.task import Task, TaskStatus
from app.models.time_log import TimeLog
from app.models.user import User

DEMO_EMAIL = "demo@example.com"
DEMO_PASSWORD = "DemoPass123!"


async def seed_demo() -> None:
    async with async_session_factory() as db:
        existing = (
            await db.execute(select(User).where(User.email == DEMO_EMAIL))
        ).scalar_one_or_none()
        if existing is not None:
            print(f"Demo user {DEMO_EMAIL} already exists; skipping seed.")
            return

        user = User(
            email=DEMO_EMAIL,
            password_hash=hash_password(DEMO_PASSWORD),
            timezone="America/New_York",
        )
        db.add(user)
        await db.flush()

        t1 = Task(
            user_id=user.id,
            title="Finalize Q4 API documentation",
            description="Verify OpenAPI schemas and auth examples.",
            raw_input="Finalize Q4 API documentation and verify OpenAPI schemas",
            status=TaskStatus.COMPLETED,
        )
        t2 = Task(
            user_id=user.id,
            title="Implement daily summary charts",
            description="Review timezone-aware midnight splitting.",
            raw_input="Implement daily summary charts",
            status=TaskStatus.IN_PROGRESS,
        )
        t3 = Task(
            user_id=user.id,
            title="Prepare production deployment checklist",
            description="Confirm CORS_ORIGINS and COOKIE_SECURE=true.",
            raw_input="Prepare production deployment checklist",
            status=TaskStatus.PENDING,
        )
        db.add_all([t1, t2, t3])
        await db.flush()

        now = datetime.now(UTC)
        yesterday = now - timedelta(days=1)

        db.add_all(
            [
                TimeLog(
                    user_id=user.id,
                    task_id=t1.id,
                    started_at=yesterday - timedelta(hours=2),
                    ended_at=yesterday - timedelta(minutes=30),
                ),
                TimeLog(
                    user_id=user.id,
                    task_id=t2.id,
                    started_at=now - timedelta(hours=2),
                    ended_at=now - timedelta(minutes=45),
                ),
                TimeLog(
                    user_id=user.id,
                    task_id=t2.id,
                    started_at=now - timedelta(minutes=30),
                    ended_at=now - timedelta(minutes=10),
                ),
            ]
        )
        await db.commit()
        print(f"Seeded demo account: {DEMO_EMAIL} / {DEMO_PASSWORD}")


if __name__ == "__main__":
    asyncio.run(seed_demo())
