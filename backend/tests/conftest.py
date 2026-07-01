import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.database import Base, engine
from app.main import app


@pytest.fixture(scope="session", autouse=True)
def _create_schema():
    # Ensure tables exist (idempotent alongside Alembic migrations).
    Base.metadata.create_all(bind=engine)
    yield


@pytest.fixture(autouse=True)
def _clean_tables():
    # Start each test from an empty application state.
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
