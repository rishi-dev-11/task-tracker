from fastapi import Request, Response, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.types import ASGIApp

from app.core.security import verify_csrf_token

CSRF_COOKIE_NAME = "csrf_token"
CSRF_HEADER_NAME = "X-CSRF-Token"
SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS", "TRACE"})


class CSRFMiddleware(BaseHTTPMiddleware):
    """Enforce double-submit CSRF token validation on mutating API requests."""

    def __init__(self, app: ASGIApp, api_prefix: str) -> None:
        super().__init__(app)
        self._exempt_paths = frozenset(
            {
                f"{api_prefix}/auth/login",
                f"{api_prefix}/auth/register",
                f"{api_prefix}/auth/forgot-password",
                f"{api_prefix}/auth/reset-password",
            }
        )

    async def dispatch(
        self,
        request: Request,
        call_next: RequestResponseEndpoint,
    ) -> Response:
        if request.method in SAFE_METHODS or request.url.path in self._exempt_paths:
            return await call_next(request)

        cookie_token = request.cookies.get(CSRF_COOKIE_NAME)
        header_token = request.headers.get(CSRF_HEADER_NAME)
        if not verify_csrf_token(cookie_token, header_token):
            return JSONResponse(
                status_code=status.HTTP_403_FORBIDDEN,
                content={"detail": "CSRF token missing or invalid."},
            )

        return await call_next(request)
