"""
API Gateway → Incident Service proxy routes.
"""
from fastapi import APIRouter, Request, Response

from app.core.config import settings
from app.core.proxy import proxy_request

router = APIRouter()

_BASE = settings.INCIDENT_SERVICE_URL


@router.api_route(
    "/api/v1/incidents",
    methods=["GET", "POST"],
    tags=["incidents"],
    summary="List or create incidents",
)
@router.api_route(
    "/v1/incidents",
    methods=["GET", "POST"],
    include_in_schema=False,
)
async def incidents_collection(request: Request) -> Response:
    return await proxy_request(request, _BASE)


@router.api_route(
    "/api/v1/incidents/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    tags=["incidents"],
    summary="Incident resource operations",
)
@router.api_route(
    "/v1/incidents/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    include_in_schema=False,
)
async def incidents_resource(request: Request, path: str) -> Response:
    return await proxy_request(request, _BASE)
