"""
API Gateway → Dispatch Service proxy routes.

/api/v1/assignments/* is routed to the dispatch-service (port 8005 inside the network).
"""
from fastapi import APIRouter, Request, Response

from app.core.config import settings
from app.core.proxy import proxy_request

router = APIRouter()

_BASE = settings.DISPATCH_SERVICE_URL


@router.api_route(
    "/api/v1/assignments",
    methods=["GET", "POST"],
    tags=["assignments"],
    summary="List or create assignments (via dispatch-service)",
)
@router.api_route(
    "/v1/assignments",
    methods=["GET", "POST"],
    include_in_schema=False,
)
async def assignments_collection(request: Request) -> Response:
    return await proxy_request(request, _BASE)


@router.api_route(
    "/api/v1/assignments/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    tags=["assignments"],
    summary="Assignment resource operations (via dispatch-service)",
)
@router.api_route(
    "/v1/assignments/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    include_in_schema=False,
)
async def assignments_resource(request: Request, path: str) -> Response:
    return await proxy_request(request, _BASE)
