"""
Reverse-proxy helper.

Each router uses `proxy_request` to forward the incoming FastAPI Request
to the appropriate downstream service and stream the response back.
No business logic lives here — only transport.
"""
import logging
from typing import AsyncIterator
from urllib.parse import urlsplit

import httpx
from fastapi import Request, Response
from fastapi.responses import StreamingResponse

logger = logging.getLogger(__name__)

# Single shared async client for the lifetime of the gateway process
_client: httpx.AsyncClient | None = None


def get_http_client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(
                connect=10.0,
                read=120.0,   # uploads can take time
                write=120.0,
                pool=10.0,
            )
        )
    return _client


async def close_http_client() -> None:
    global _client
    if _client and not _client.is_closed:
        await _client.aclose()
    _client = None


# Headers the gateway must NOT forward to downstream services
_HOP_BY_HOP = frozenset(
    [
        "host",
        "connection",
        "transfer-encoding",
        "te",
        "trailers",
        "upgrade",
        "keep-alive",
        "proxy-authorization",
        "proxy-authenticate",
    ]
)


async def proxy_request(request: Request, target_base_url: str) -> Response:
    """
    Forward *request* to *target_base_url* + request.url.path,
    preserving method, headers, query params, and body.
    Returns the downstream response as a FastAPI Response.
    """
    client = get_http_client()

    # Build the downstream URL
    # Rewrite /v1/ → /api/v1/ so the frontend can use VITE_API_URL=http://localhost:8000
    # without needing the /api prefix (which would break the Vite proxy config)
    path = request.url.path
    if path.startswith("/v1/"):
        path = "/api" + path
    query = request.url.query
    url = f"{target_base_url.rstrip('/')}{path}"
    if query:
        url = f"{url}?{query}"

    # Filter hop-by-hop headers
    headers = {
        k: v
        for k, v in request.headers.items()
        if k.lower() not in _HOP_BY_HOP
    }
    # Forward the client's real IP
    headers["x-forwarded-for"] = request.client.host if request.client else "unknown"
    headers["x-forwarded-proto"] = request.url.scheme

    body = await request.body()

    logger.debug("Gateway → %s %s", request.method, url)

    try:
        upstream = await client.request(
            method=request.method,
            url=url,
            headers=headers,
            content=body,
        )
    except httpx.ConnectError as exc:
        logger.error("Could not reach upstream %s: %s", target_base_url, exc)
        return Response(
            content=b'{"detail":"Service unavailable"}',
            status_code=503,
            media_type="application/json",
        )
    except httpx.TimeoutException as exc:
        logger.error("Upstream timeout %s: %s", target_base_url, exc)
        return Response(
            content=b'{"detail":"Gateway timeout"}',
            status_code=504,
            media_type="application/json",
        )

    # Strip hop-by-hop response headers
    response_headers = {
        k: v
        for k, v in upstream.headers.items()
        if k.lower() not in _HOP_BY_HOP
    }
    if "location" in response_headers:
        location = urlsplit(response_headers["location"])
        response_headers["location"] = location.path or "/"
        if location.query:
            response_headers["location"] += f"?{location.query}"

    return Response(
        content=upstream.content,
        status_code=upstream.status_code,
        headers=response_headers,
        media_type=upstream.headers.get("content-type"),
    )
