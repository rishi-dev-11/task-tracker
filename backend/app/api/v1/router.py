from fastapi import APIRouter

from app.api.v1.auth import auth_router
from app.api.v1.health import health_router
from app.api.v1.summaries import summaries_router
from app.api.v1.tasks import tasks_router
from app.api.v1.time_logs import time_logs_router
from app.api.v1.users import users_router

api_v1_router = APIRouter()
api_v1_router.include_router(health_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(users_router)
api_v1_router.include_router(tasks_router)
api_v1_router.include_router(time_logs_router)
api_v1_router.include_router(summaries_router)
