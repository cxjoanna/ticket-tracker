"""Test setup.

Tests must NEVER run against the live application database. We derive a
dedicated ``*_test`` database from DATABASE_URL (or honor TEST_DATABASE_URL),
create it if needed, and point the app's engine at it *before* any app module
is imported — so importing ``app.database`` builds its engine against the test
database. This keeps ``docker compose run --rm app pytest`` from truncating
real data.
"""

import os

from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

_DEFAULT_DB = "postgresql+psycopg://tickets:tickets@db:5432/tickets"


def _derive_test_url(url_str: str) -> str:
    url = make_url(url_str)
    db = url.database or "tickets"
    if not db.endswith("_test"):
        db = f"{db}_test"
    return url.set(database=db).render_as_string(hide_password=False)


# Resolve the test database URL and export it BEFORE importing the app, so the
# app's module-level engine binds to the test database.
_TEST_URL = os.environ.get("TEST_DATABASE_URL") or _derive_test_url(
    os.environ.get("DATABASE_URL", _DEFAULT_DB)
)
os.environ["DATABASE_URL"] = _TEST_URL


def _ensure_test_database() -> None:
    """Create the test database if it does not already exist."""
    url = make_url(_TEST_URL)
    admin_url = url.set(database="postgres").render_as_string(hide_password=False)
    admin_engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    try:
        with admin_engine.connect() as conn:
            exists = conn.execute(
                text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": url.database}
            ).scalar()
            if not exists:
                conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    finally:
        admin_engine.dispose()


_ensure_test_database()

# Import the app only after the test database exists and DATABASE_URL is set.
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _create_schema():
    # Ensure tables exist (idempotent alongside Alembic migrations).
    Base.metadata.create_all(bind=engine)
    yield


@pytest.fixture(autouse=True)
def _clean_tables():
    # Start each test from an empty application state (test database only).
    with engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE comments, tickets, epics, teams, "
                "email_verification_tokens, users RESTART IDENTITY CASCADE"
            )
        )
    yield


@pytest.fixture()
def client(monkeypatch):
    # Avoid real SMTP in tests.
    monkeypatch.setattr("app.routers.auth.send_verification_email", lambda *a, **k: None)
    with TestClient(app) as c:
        yield c
