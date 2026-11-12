import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.proxy import close_http_client, get_http_client
from app.core.auth_middleware import JWTMiddleware
from app.routers import assignments, incidents, notifications, technicians, users, auth

logging.basicConfig(level=settings.LOG_LEVEL)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Smart City API Gateway",
    description="Single entry point — routes requests to microservices and validates JWT tokens.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# ── Middleware (order matters — CORS first, then JWT) ──────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(JWTMiddleware)


# ── Lifecycle ──────────────────────────────────────────────────────────────
@app.on_event("startup")
async def startup() -> None:
    logger.info("Starting %s...", settings.SERVICE_NAME)
    get_http_client()
    logger.info(
        "Routes: /auth → user-service | /users → user-service | "
        "/technicians → user-service | /incidents → incident-service | "
        "/assignments → dispatch-service | /notifications → notification-service"
    )


@app.on_event("shutdown")
async def shutdown() -> None:
    await close_http_client()
    logger.info("%s stopped.", settings.SERVICE_NAME)


# ── Routers ────────────────────────────────────────────────────────────────
app.include_router(auth.router)           # PUBLIC  — /api/v1/auth/*
app.include_router(users.router)          # PROTECTED — /api/v1/users/*
app.include_router(incidents.router)      # PROTECTED — /api/v1/incidents/*
app.include_router(technicians.router)    # PROTECTED — /api/v1/technicians/*
app.include_router(assignments.router)    # PROTECTED — /api/v1/assignments/*
app.include_router(notifications.router)  # PROTECTED — /api/v1/notifications/*


@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "service": settings.SERVICE_NAME}


@app.get("/", tags=["root"])
async def root() -> dict:
    return {
        "service": settings.SERVICE_NAME,
        "version": "1.0.0",
        "docs": "/docs",
        "health": "/health",
    }
