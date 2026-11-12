import secrets
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # ── Service ───────────────────────────────────────────────────────────
    SERVICE_NAME: str = "user-service"
    SERVICE_PORT: int = 8001
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"

    # ── PostgreSQL ────────────────────────────────────────────────────────
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = ""
    POSTGRES_HOST: str = "postgres"
    POSTGRES_PORT: int = 5432
    POSTGRES_DB: str = "smartcity_db"
    DB_SCHEMA: str = "users"

    # ── RabbitMQ ──────────────────────────────────────────────────────────
    RABBITMQ_USER: str = "smartcity"
    RABBITMQ_PASSWORD: str = "change_me"
    RABBITMQ_HOST: str = "rabbitmq"
    RABBITMQ_PORT: int = 5672

    # ── JWT ───────────────────────────────────────────────────────────────
    JWT_SECRET_KEY: str = secrets.token_urlsafe(64)
    # Override with a stable value in .env — the default rotates on restart
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 60       # 1 hour
    JWT_REFRESH_TOKEN_EXPIRE_DAYS: int = 30         # 30 days

    # ── Email (SMTP) ──────────────────────────────────────────────────────
    SMTP_HOST: str = "localhost"
    SMTP_PORT: int = 1025          # MailHog / Mailtrap dev default
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@smartcity.local"
    SMTP_FROM_NAME: str = "Smart City"
    SMTP_USE_TLS: bool = False     # True in production

    # ── Frontend URL (for email links) ────────────────────────────────────
    FRONTEND_URL: str = "http://localhost:3000"

    # ── Google OAuth 2.0 ─────────────────────────────────────────────────
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/v1/auth/google/callback"

    # ── Email verification ────────────────────────────────────────────────
    EMAIL_VERIFICATION_EXPIRE_HOURS: int = 24
    PASSWORD_RESET_EXPIRE_HOURS: int = 2

    # ── Inter-service ─────────────────────────────────────────────────────
    TECHNICIAN_SERVICE_URL: str = "http://localhost:8007"

    @property
    def database_url(self) -> str:
        return (
            f"postgresql+asyncpg://{self.POSTGRES_USER}:{self.POSTGRES_PASSWORD}"
            f"@{self.POSTGRES_HOST}:{self.POSTGRES_PORT}/{self.POSTGRES_DB}"
        )

    @property
    def rabbitmq_url(self) -> str:
        return (
            f"amqp://{self.RABBITMQ_USER}:{self.RABBITMQ_PASSWORD}"
            f"@{self.RABBITMQ_HOST}:{self.RABBITMQ_PORT}/"
        )


settings = Settings()
