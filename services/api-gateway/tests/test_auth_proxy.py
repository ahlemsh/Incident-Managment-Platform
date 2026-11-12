import pytest

from app.core.auth_middleware import _is_public


def test_only_auth_route_prefixes_are_public():
    assert _is_public("/v1/auth/login")
    assert _is_public("/api/v1/auth/login")
    assert not _is_public("/api/v1/users/auth/reset")


@pytest.mark.asyncio
async def test_legacy_auth_path_is_forwarded_to_user_service(client, httpx_mock):
    httpx_mock.add_response(
        url="http://user-service:8001/api/v1/auth/login",
        method="POST",
        status_code=200,
        json={"access_token": "access", "refresh_token": "refresh"},
    )

    response = await client.post("/v1/auth/login", json={"email": "user@example.com"})

    assert response.status_code == 200
    assert response.json() == {
        "access_token": "access",
        "refresh_token": "refresh",
    }
