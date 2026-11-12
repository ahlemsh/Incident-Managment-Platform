"""
API Gateway → User Service proxy routes for technician profiles.

/api/v1/technicians/* is now handled by the Users service (port 8001).
technician-service (port 8007) has been absorbed into Users service.
"""
from fastapi import APIRouter, Request, Response

from app.core.config import settings
from app.core.proxy import proxy_request

router = APIRouter()

# Route to user-service — technician-service is merged in
_BASE = settings.USER_SERVICE_URL


@router.api_route(
    "/api/v1/technicians",
    methods=["GET", "POST"],
    tags=["technicians"],
    summary="List or create technicians",
)
@router.api_route(
    "/v1/technicians",
    methods=["GET", "POST"],
    include_in_schema=False,
)
async def technicians_collection(request: Request) -> Response:
    return await proxy_request(request, _BASE)


@router.api_route(
    "/api/v1/technicians/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    tags=["technicians"],
    summary="Technician resource operations",
)
@router.api_route(
    "/v1/technicians/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    include_in_schema=False,
)
async def technicians_resource(request: Request, path: str) -> Response:
    return await proxy_request(request, _BASE)
