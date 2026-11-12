"""
API Gateway → Auth proxy.
All /api/v1/auth/* requests are forwarded to user-service.
No business logic here.
"""
from fastapi import APIRouter, Request, Response

from app.core.config import settings
from app.core.proxy import proxy_request

router = APIRouter()

_BASE = settings.USER_SERVICE_URL


@router.api_route(
    "/api/v1/auth/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    tags=["auth"],
    summary="Auth proxy → user-service",
)
@router.api_route(
    "/v1/auth/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    include_in_schema=False,
)
async def auth_proxy(request: Request, path: str) -> Response:
    return await proxy_request(request, _BASE)
