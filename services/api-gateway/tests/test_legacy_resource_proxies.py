import pytest
from jose import jwt

from app.core.config import settings


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("path", "upstream_url"),
    [
        (
            "/v1/technicians?limit=200",
            f"{settings.TECHNICIAN_SERVICE_URL}/api/v1/technicians?limit=200",
        ),
        ("/v1/users", f"{settings.USER_SERVICE_URL}/api/v1/users"),
        (
            "/api/v1/technicians?limit=200",
            f"{settings.TECHNICIAN_SERVICE_URL}/api/v1/technicians?limit=200",
        ),
        ("/api/v1/users", f"{settings.USER_SERVICE_URL}/api/v1/users"),
    ],
)
async def test_resource_paths_are_forwarded_to_api_v1(
    client, httpx_mock, path, upstream_url
):
    httpx_mock.add_response(url=upstream_url, method="GET", json=[])
    token = jwt.encode(
        {"sub": "admin-user", "role": "admin", "type": "access"},
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )

    response = await client.get(path, headers={"Authorization": f"Bearer {token}"})

    assert response.status_code == 200
    assert response.json() == []
