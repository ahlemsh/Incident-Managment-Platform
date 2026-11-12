"""
JWT middleware for the API Gateway.
- Public routes (auth, health, docs) pass through without validation.
- All other routes require a valid Bearer token.
- On success, injects X-User-Id, X-User-Email, X-User-Role headers
  so downstream services can trust the identity without re-validating.
NOTE: Uses raw ASGI middleware (not BaseHTTPMiddleware) to correctly
mutate request headers before forwarding to downstream handlers.
BaseHTTPMiddleware rebuilds Request and drops scope mutations.
"""
import json
import logging

from jose import JWTError, jwt
from starlette.types import ASGIApp, Receive, Scope, Send

from app.core.config import settings

logger = logging.getLogger(__name__)


def _is_public(path: str) -> bool:
    """
    A path is public if it contains /auth/ (handles both /v1/auth/ and
    /api/v1/auth/ regardless of VITE_API_URL prefix), or is a system route.
    """
    if "/auth/" in path:
        return True
    for prefix in ("/health", "/docs", "/redoc", "/openapi.json", "/"):
        if path == prefix or path.startswith(prefix + "?"):
            return True
    return False


class JWTMiddleware:
    """Pure ASGI middleware — correctly mutates scope headers before dispatch."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path: str = scope.get("path", "")

        if scope.get("method", "") == "OPTIONS":
            await self.app(scope, receive, send)
            return

        if _is_public(path):
            await self.app(scope, receive, send)
            return

        # ── JWT validation ──────────────────────────────────────────────────
        headers = dict(scope.get("headers", []))
        auth_header = headers.get(b"authorization", b"").decode()

        if not auth_header.startswith("Bearer "):
            await self._reject(send, 401, "Token d'authentification manquant.")
            return

        token = auth_header.split(" ", 1)[1]
        try:
            payload = jwt.decode(
                token,
                settings.JWT_SECRET_KEY,
                algorithms=[settings.JWT_ALGORITHM],
            )
        except JWTError as exc:
            logger.warning("Invalid JWT: %s", exc)
            await self._reject(send, 401, "Token invalide ou expiré.")
            return

        if payload.get("type") != "access":
            await self._reject(send, 401, "Type de token invalide.")
            return

        # ── Inject identity headers ─────────────────────────────────────────
        extra = [
            (b"x-user-id",        payload.get("sub", "").encode()),
            (b"x-user-email",     payload.get("email", "").encode()),
            (b"x-user-role",      payload.get("role", "").encode()),
            (b"x-email-verified", str(payload.get("email_verified", False)).encode()),
        ]
        existing = [
            (k, v) for k, v in scope.get("headers", [])
            if not k.lower().startswith(b"x-user-")
            and k.lower() != b"x-email-verified"
        ]
        scope["headers"] = existing + extra
        await self.app(scope, receive, send)

    @staticmethod
    async def _reject(send: Send, status: int, detail: str) -> None:
        body = json.dumps({"detail": detail}).encode()
        await send({
            "type": "http.response.start",
            "status": status,
            "headers": [
                (b"content-type",   b"application/json"),
                (b"content-length", str(len(body)).encode()),
                (b"www-authenticate", b"Bearer"),
            ],
        })
        await send({"type": "http.response.body", "body": body})
