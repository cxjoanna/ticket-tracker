# Ticket Tracker

A small, working **Kanban-style ticket tracker** built as a three-tier single-page
application backed by a relational database. Registered users organize work tickets by
team and move them through a fixed Kanban workflow via a draggable board.

This project is built to the *Hackathon Ticketing System — Participant Requirements
Specification* (v3). Scrum, sprints, SSO, and advanced project-management features are
explicitly **out of scope**.

---

## 1. What it does

- **Accounts & auth** — sign up with email + password, verify the email via a link sent
  over SMTP, then log in. Unverified accounts cannot use the app.
- **Teams** — create, rename, and delete teams. Tickets and epics are grouped by team.
- **Epics** — per-team epics with CRUD. A ticket may optionally reference one epic from
  its own team.
- **Tickets** — full CRUD with type (`bug` / `feature` / `fix`), a fixed five-state
  workflow, title, body, epic, and audit fields (created/modified timestamps, author).
- **Comments** — append-only, chronological comments on tickets.
- **Kanban board** — the primary screen: five columns (one per state) for a selected
  team, with drag-and-drop state changes persisted immediately, plus filtering by type
  and epic and a case-insensitive title search.

### Fixed ticket workflow

```
new → ready_for_implementation → in_progress → ready_for_acceptance → done
```

These are the canonical API values; the UI shows human-readable labels. Cards may be
moved directly between any two states (sequential transitions are not enforced).

---

## 2. Architecture

Three clearly separated logical tiers:

```
┌─────────────────┐      ┌──────────────────────┐      ┌────────────────┐
│  Presentation   │      │   Application / API   │      │  Persistence   │
│  React SPA      │ ───► │   FastAPI (HTTP API)  │ ───► │  PostgreSQL    │
│  (TypeScript)   │ JSON │   business logic      │ SQL  │  (RDBMS)       │
└─────────────────┘      └──────────────────────┘      └────────────────┘
```

The backend serves the compiled SPA as static assets, so the three tiers ship as a small
set of containers while remaining logically separate. All create/update/delete operations
go through the API and are persisted in PostgreSQL — the browser is never the system of
record.

### Tech stack

| Tier            | Technology                                                        |
| --------------- | ----------------------------------------------------------------- |
| Frontend        | React 18, TypeScript, Vite, `@hello-pangea/dnd` (drag-and-drop)   |
| Backend / API   | Python 3.12, FastAPI, SQLAlchemy 2.0, Pydantic                    |
| Migrations      | Alembic                                                           |
| Database        | PostgreSQL 16                                                     |
| Auth            | JWT bearer tokens; passwords hashed with **Argon2id**            |
| Email           | SMTP (configurable; supports `relay1.dataart.com`), Mailpit for local dev |
| Orchestration   | Docker Compose                                                    |

---

## 3. Prerequisites

The **only** host requirement is Docker with Compose v2:

- Docker Engine 24+ / Docker Desktop, with `docker compose`.

No host-installed Node, Python, or PostgreSQL runtime is needed. The application runs on a
clean Windows, macOS, or Linux machine.

---

## 4. Configuration

Configuration is supplied through environment variables. Copy the example file and adjust
as needed:

```bash
cp .env.example .env
```

| Variable             | Description                                          | Default (dev)            |
| -------------------- | ---------------------------------------------------- | ------------------------ |
| `POSTGRES_USER`      | Database user                                        | `tickets`                |
| `POSTGRES_PASSWORD`  | Database password                                    | *(set in `.env`)*        |
| `POSTGRES_DB`        | Database name                                        | `tickets`                |
| `JWT_SECRET`         | Secret used to sign access tokens                    | *(set in `.env`)*        |
| `SMTP_HOST`          | SMTP server host (e.g. `relay1.dataart.com`)         | `mailpit`                |
| `SMTP_PORT`          | SMTP server port                                     | `1025`                   |
| `SMTP_USERNAME`      | SMTP username (optional)                             | *(empty)*                |
| `SMTP_PASSWORD`      | SMTP password (optional)                             | *(empty)*                |
| `SMTP_FROM`          | From address for verification emails                 | `no-reply@ticket.local`  |
| `APP_BASE_URL`       | Public base URL used to build verification links     | `http://localhost:8000`  |

> **Secrets are never committed.** `.env` is git-ignored; only `.env.example` (with
> placeholder values) is tracked. No user password or secret is hard-coded in source.

---

## 5. Running the application

From the repository root:

```bash
docker compose up --build
```

This builds and starts every tier. On first start, database **migrations run
automatically**, creating the schema with no application data (a fresh database contains
only schema and migration metadata — no seed users, teams, epics, tickets, or comments).

Once up:

- **App (SPA + API):** http://localhost:8000
- **API docs (OpenAPI):** http://localhost:8000/docs
- **Mailpit (captured dev email):** http://localhost:8025

To stop and remove containers:

```bash
docker compose down          # keep the database volume
docker compose down -v       # also delete the database volume (fresh start)
```

### First run

1. Open the app and **sign up** with an email and a password (min. 8 characters).
2. Open **Mailpit** (http://localhost:8025) to find the verification email, and click the
   link. (With a real SMTP relay configured, the email is delivered to your inbox.)
3. **Log in** with your now-verified account.
4. Create a **team**, optionally some **epics**, then create **tickets** and drag them
   across the board.

---

## 6. Project structure

```
.
├── docker-compose.yml        # db + backend(+SPA) + mailpit
├── .env.example              # configuration template (committed)
├── backend/                  # FastAPI app, SQLAlchemy models, Alembic migrations, tests
├── frontend/                 # React + TypeScript SPA (built and served by the backend)
└── README.md
```

---

## 7. Testing

Automated tests cover at least one backend business flow and one API/frontend flow.

```bash
# Backend tests — run inside the app container.
# Tests use an isolated "<db>_test" database (created automatically), so they
# never touch your application data.
docker compose run --rm app pytest
```

The frontend has no long-running service (its assets are built into the `app`
image), so its tests run in a throwaway Node container — no host Node required:

```bash
# Frontend tests (run from the repository root)
docker run --rm -v "${PWD}/frontend:/app" -w /app node:20-alpine \
  sh -c "npm install && npm test"
```

---

## 8. Scope

**In scope (mandatory):** authentication with email verification, teams, epics, tickets,
comments, and a draggable Kanban board.

**Out of scope:** Scrum/sprints/backlogs, SSO/OAuth/social login, fine-grained roles and
team membership, file attachments, notifications, real-time multi-user updates, custom
workflows, time tracking, and reporting dashboards.

**Possible stretch features (not guaranteed):** password reset, editing/deleting own
comments, ticket activity history, virtualized board rendering.
