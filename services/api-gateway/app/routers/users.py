"""
API Gateway → User Service proxy routes.
All /api/v1/users/** requests are forwarded to user-service.
"""
from fastapi import APIRouter, Request, Response

from app.core.config import settings
from app.core.proxy import proxy_request

router = APIRouter()

_BASE = settings.USER_SERVICE_URL


@router.api_route(
    "/api/v1/users",
    methods=["GET", "POST"],
    tags=["users"],
    summary="List or create users",
)
@router.api_route(
    "/v1/users",
    methods=["GET", "POST"],
    include_in_schema=False,
)
async def users_collection(request: Request) -> Response:
    return await proxy_request(request, _BASE)


@router.api_route(
    "/api/v1/users/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    tags=["users"],
    summary="User resource operations",
)
@router.api_route(
    "/v1/users/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    include_in_schema=False,
)
async def users_resource(request: Request, path: str) -> Response:
    return await proxy_request(request, _BASE)
