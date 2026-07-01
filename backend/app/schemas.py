import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from .models import TICKET_STATES, TICKET_TYPES

TicketType = Literal["bug", "feature", "fix"]
TicketState = Literal[
    "new",
    "ready_for_implementation",
    "in_progress",
    "ready_for_acceptance",
    "done",
]

NonEmptyStr = Annotated[str, Field(min_length=1)]


def _trimmed_nonempty(value: str, field: str) -> str:
    trimmed = value.strip()
    if not trimmed:
        raise ValueError(f"{field} must not be empty")
    return trimmed


# --- Auth ---
class SignupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class ResendRequest(BaseModel):
    email: EmailStr


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    email: str
    email_verified: bool


# --- Teams ---
class TeamCreate(BaseModel):
    name: str

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        return _trimmed_nonempty(v, "Team name")


class TeamUpdate(TeamCreate):
    pass


class TeamResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    created_at: datetime
    modified_at: datetime
    ticket_count: int = 0
    epic_count: int = 0


# --- Epics ---
class EpicCreate(BaseModel):
    team_id: uuid.UUID
    title: str
    description: str | None = None

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        return _trimmed_nonempty(v, "Epic title")

    @field_validator("description")
    @classmethod
    def _desc(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None


class EpicUpdate(BaseModel):
    title: str
    description: str | None = None

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        return _trimmed_nonempty(v, "Epic title")

    @field_validator("description")
    @classmethod
    def _desc(cls, v: str | None) -> str | None:
        if v is None:
            return None
        v = v.strip()
        return v or None


class EpicResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    team_id: uuid.UUID
    title: str
    description: str | None
    created_at: datetime
    modified_at: datetime
    ticket_count: int = 0


# --- Tickets ---
class TicketCreate(BaseModel):
    team_id: uuid.UUID
    type: TicketType
    title: str
    body: str
    epic_id: uuid.UUID | None = None
    state: TicketState = "new"

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        return _trimmed_nonempty(v, "Title")

    @field_validator("body")
    @classmethod
    def _body(cls, v: str) -> str:
        return _trimmed_nonempty(v, "Body")


class TicketUpdate(BaseModel):
    """Full update of editable fields (team, type, epic, title, body, state)."""

    team_id: uuid.UUID
    type: TicketType
    title: str
    body: str
    epic_id: uuid.UUID | None = None
    state: TicketState

    @field_validator("title")
    @classmethod
    def _title(cls, v: str) -> str:
        return _trimmed_nonempty(v, "Title")

    @field_validator("body")
    @classmethod
    def _body(cls, v: str) -> str:
        return _trimmed_nonempty(v, "Body")


class TicketStateUpdate(BaseModel):
    """Lightweight update used by drag-and-drop on the board."""

    state: TicketState


class TicketResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    team_id: uuid.UUID
    epic_id: uuid.UUID | None
    type: TicketType
    state: TicketState
    title: str
    body: str
    created_by: uuid.UUID
    created_by_email: str | None = None
    epic_title: str | None = None
    created_at: datetime
    modified_at: datetime


# --- Comments ---
class CommentCreate(BaseModel):
    body: str

    @field_validator("body")
    @classmethod
    def _body(cls, v: str) -> str:
        return _trimmed_nonempty(v, "Comment")


class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    ticket_id: uuid.UUID
    author_id: uuid.UUID
    author_email: str | None = None
    body: str
    created_at: datetime


# Re-exported for callers needing the canonical tuples.
__all__ = [
    "TICKET_TYPES",
    "TICKET_STATES",
]
