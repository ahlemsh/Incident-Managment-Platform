"""
API Gateway → Notification Service proxy routes.
"""
from fastapi import APIRouter, Request, Response

from app.core.config import settings
from app.core.proxy import proxy_request

router = APIRouter()

_BASE = settings.NOTIFICATION_SERVICE_URL


@router.api_route(
    "/api/v1/notifications",
    methods=["GET", "POST"],
    tags=["notifications"],
    summary="List or create notifications",
)
@router.api_route(
    "/v1/notifications",
    methods=["GET", "POST"],
    include_in_schema=False,
)
async def notifications_collection(request: Request) -> Response:
    return await proxy_request(request, _BASE)


@router.api_route(
    "/api/v1/notifications/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    tags=["notifications"],
    summary="Notification resource operations",
)
@router.api_route(
    "/v1/notifications/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    include_in_schema=False,
)
async def notifications_resource(request: Request, path: str) -> Response:
    return await proxy_request(request, _BASE)
