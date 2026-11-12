import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.messaging.connection import close_connection, get_connection
from app.routers import auth, technicians, users

logging.basicConfig(level=settings.LOG_LEVEL)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="User Service",
    description="Manages user accounts, authentication and roles for the Smart City platform.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup() -> None:
    logger.info("Starting %s...", settings.SERVICE_NAME)
    try:
        await get_connection()
        logger.info("RabbitMQ connection established.")
    except Exception as exc:
        logger.warning("RabbitMQ not available at startup: %s", exc)


@app.on_event("shutdown")
async def shutdown() -> None:
    await close_connection()
    logger.info("%s stopped.", settings.SERVICE_NAME)


# Routers
app.include_router(auth.router)         # /api/v1/auth/*
app.include_router(users.router)        # /api/v1/users/*
app.include_router(technicians.router)  # /api/v1/technicians/*


@app.get("/health", tags=["health"])
async def health() -> dict:
    return {"status": "ok", "service": settings.SERVICE_NAME}
