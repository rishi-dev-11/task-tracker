from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db

health_router = APIRouter(tags=["health"])


@health_router.get("/health")
async def health_check(
    db: Annotated[AsyncSession, Depends(get_db)],
) -> dict[str, str]:
    """Verify API and database connectivity."""
    await db.execute(text("SELECT 1"))
    return {"status": "ok"}
