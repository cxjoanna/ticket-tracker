from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application configuration, sourced from environment variables."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://tickets:tickets@db:5432/tickets"

    # Auth
    jwt_secret: str = "dev-only-insecure-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_ttl_minutes: int = 60 * 24  # 24h

    # Email verification token lifetime (spec: 24h, single-use)
    verification_token_ttl_hours: int = 24

    # SMTP
    smtp_host: str = "mailpit"
    smtp_port: int = 1025
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from: str = "no-reply@ticket.local"
    smtp_use_tls: bool = False

    # Public base URL used to build verification links.
    app_base_url: str = "http://localhost:8000"

    # Path to compiled SPA assets (present in the container image).
    static_dir: str = "static"


@lru_cache
def get_settings() -> Settings:
    return Settings()
