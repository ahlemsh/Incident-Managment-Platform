import secrets
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    SERVICE_NAME: str = "api-gateway"
    SERVICE_PORT: int = 8000
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"

    # Downstream service URLs — defaults are Docker hostnames,
    # overridden by .env in local dev
    USER_SERVICE_URL: str = "http://user-service:8001"
    INCIDENT_SERVICE_URL: str = "http://incident-service:8002"
    DISPATCH_SERVICE_URL: str = "http://dispatch-service:8005"
    NOTIFICATION_SERVICE_URL: str = "http://notification-service:8006"

    # CORS
    CORS_ORIGINS: list[str] = ["*"]

    # JWT — must match user-service exactly
    JWT_SECRET_KEY: str = secrets.token_urlsafe(64)
    JWT_ALGORITHM: str = "HS256"


settings = Settings()
