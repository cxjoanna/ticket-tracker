"""End-to-end backend business flow: signup → verify → login → team → epic →
ticket → comment → drag, exercising the key invariants from the spec."""

from sqlalchemy import select

from app.database import SessionLocal
from app.models import EmailVerificationToken, User


def _verified_token_for(email: str) -> str:
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        token = db.scalar(
            select(EmailVerificationToken).where(EmailVerificationToken.user_id == user.id)
        )
        return token.token


def _signup_login(client, email="alex@example.com", password="password123") -> str:
    r = client.post("/api/auth/signup", json={"email": email, "password": password})
    assert r.status_code == 201

    # Cannot log in before verifying.
    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 403

    token = _verified_token_for(email)
    r = client.post("/api/auth/verify", params={"token": token})
    assert r.status_code == 200

    # Token is single-use.
    r = client.post("/api/auth/verify", params={"token": token})
    assert r.status_code == 400

    r = client.post("/api/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200
    return r.json()["access_token"]


def _auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def test_signup_is_case_insensitive_and_unique(client):
    r = client.post("/api/auth/signup", json={"email": "Alex@Example.com", "password": "password123"})
    assert r.status_code == 201
    r = client.post("/api/auth/signup", json={"email": "alex@example.com", "password": "password123"})
    assert r.status_code == 409


def test_unauthenticated_is_rejected(client):
    assert client.get("/api/teams").status_code == 401


def test_full_flow(client):
    token = _signup_login(client)
    h = _auth(token)

    # Create a team.
    r = client.post("/api/teams", json={"name": "Payments Team"}, headers=h)
    assert r.status_code == 201
    team = r.json()
    assert team["ticket_count"] == 0 and team["epic_count"] == 0

    # Duplicate team name (case-insensitive) → 409.
    assert client.post("/api/teams", json={"name": "payments team"}, headers=h).status_code == 409

    # Create an epic in the team.
    r = client.post(
        "/api/epics", json={"team_id": team["id"], "title": "Checkout reliability"}, headers=h
    )
    assert r.status_code == 201
    epic = r.json()

    # Create a ticket referencing that epic.
    r = client.post(
        "/api/tickets",
        json={
            "team_id": team["id"],
            "type": "bug",
            "title": "Payment fails for expired card",
            "body": "Steps to reproduce...",
            "epic_id": epic["id"],
        },
        headers=h,
    )
    assert r.status_code == 201
    ticket = r.json()
    assert ticket["state"] == "new"
    original_modified = ticket["modified_at"]

    # Deleting a team / epic that is referenced → 409.
    assert client.delete(f"/api/teams/{team['id']}", headers=h).status_code == 409
    assert client.delete(f"/api/epics/{epic['id']}", headers=h).status_code == 409

    # Adding a comment must NOT change the ticket's modified timestamp.
    r = client.post(f"/api/tickets/{ticket['id']}/comments", json={"body": "Reproduced."}, headers=h)
    assert r.status_code == 201
    r = client.get(f"/api/tickets/{ticket['id']}", headers=h)
    assert r.json()["modified_at"] == original_modified

    # Drag-and-drop state change persists and advances modified_at.
    r = client.patch(f"/api/tickets/{ticket['id']}/state", json={"state": "in_progress"}, headers=h)
    assert r.status_code == 200
    assert r.json()["state"] == "in_progress"
    assert r.json()["modified_at"] != original_modified

    # Filter/search on the board.
    r = client.get("/api/tickets", params={"team_id": team["id"], "q": "expired"}, headers=h)
    assert len(r.json()) == 1
    r = client.get("/api/tickets", params={"team_id": team["id"], "q": "nomatch"}, headers=h)
    assert r.json() == []


def test_epic_must_match_ticket_team(client):
    token = _signup_login(client)
    h = _auth(token)
    t1 = client.post("/api/teams", json={"name": "Team A"}, headers=h).json()
    t2 = client.post("/api/teams", json={"name": "Team B"}, headers=h).json()
    epic_b = client.post("/api/epics", json={"team_id": t2["id"], "title": "B epic"}, headers=h).json()

    # Ticket in team A referencing an epic from team B → rejected.
    r = client.post(
        "/api/tickets",
        json={
            "team_id": t1["id"],
            "type": "feature",
            "title": "X",
            "body": "Y",
            "epic_id": epic_b["id"],
        },
        headers=h,
    )
    assert r.status_code == 400


def test_invalid_enum_rejected(client):
    token = _signup_login(client)
    h = _auth(token)
    team = client.post("/api/teams", json={"name": "Team"}, headers=h).json()
    r = client.post(
        "/api/tickets",
        json={"team_id": team["id"], "type": "invalid", "title": "X", "body": "Y"},
        headers=h,
    )
    assert r.status_code == 422
