import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Comment, Epic, Team, Ticket, User, utcnow
from ..schemas import (
    CommentCreate,
    CommentResponse,
    TicketCreate,
    TicketResponse,
    TicketStateUpdate,
    TicketType,
    TicketUpdate,
)

router = APIRouter(prefix="/api/tickets", tags=["tickets"], dependencies=[Depends(get_current_user)])


def _to_response(db: Session, ticket: Ticket) -> TicketResponse:
    author = db.get(User, ticket.created_by)
    epic_title = None
    if ticket.epic_id is not None:
        epic = db.get(Epic, ticket.epic_id)
        epic_title = epic.title if epic else None
    return TicketResponse(
        id=ticket.id,
        team_id=ticket.team_id,
        epic_id=ticket.epic_id,
        type=ticket.type,
        state=ticket.state,
        title=ticket.title,
        body=ticket.body,
        created_by=ticket.created_by,
        created_by_email=author.email if author else None,
        epic_title=epic_title,
        created_at=ticket.created_at,
        modified_at=ticket.modified_at,
    )


def _get_ticket_or_404(db: Session, ticket_id: uuid.UUID) -> Ticket:
    ticket = db.get(Ticket, ticket_id)
    if ticket is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found")
    return ticket


def _validate_team_and_epic(db: Session, team_id: uuid.UUID, epic_id: uuid.UUID | None) -> None:
    if db.get(Team, team_id) is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Team does not exist")
    if epic_id is not None:
        epic = db.get(Epic, epic_id)
        if epic is None:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Epic does not exist")
        if epic.team_id != team_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Epic must belong to the same team as the ticket",
            )


@router.get("", response_model=list[TicketResponse])
def list_tickets(
    team_id: uuid.UUID = Query(..., description="Team board to load"),
    type: TicketType | None = Query(default=None),
    epic_id: uuid.UUID | None = Query(default=None),
    q: str | None = Query(default=None, description="Case-insensitive title substring"),
    db: Session = Depends(get_db),
):
    stmt = select(Ticket).where(Ticket.team_id == team_id)
    if type is not None:
        stmt = stmt.where(Ticket.type == type)
    if epic_id is not None:
        stmt = stmt.where(Ticket.epic_id == epic_id)
    if q:
        stmt = stmt.where(Ticket.title.ilike(f"%{q.strip()}%"))
    # Within a column the board orders by most recently modified first.
    stmt = stmt.order_by(Ticket.modified_at.desc())
    tickets = db.scalars(stmt).all()
    return [_to_response(db, t) for t in tickets]


@router.post("", response_model=TicketResponse, status_code=status.HTTP_201_CREATED)
def create_ticket(payload: TicketCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    _validate_team_and_epic(db, payload.team_id, payload.epic_id)
    now = utcnow()
    ticket = Ticket(
        team_id=payload.team_id,
        epic_id=payload.epic_id,
        type=payload.type,
        state=payload.state,
        title=payload.title,
        body=payload.body,
        created_by=user.id,
        created_at=now,
        modified_at=now,
    )
    db.add(ticket)
    db.commit()
    db.refresh(ticket)
    return _to_response(db, ticket)


@router.get("/{ticket_id}", response_model=TicketResponse)
def get_ticket(ticket_id: uuid.UUID, db: Session = Depends(get_db)):
    return _to_response(db, _get_ticket_or_404(db, ticket_id))


@router.put("/{ticket_id}", response_model=TicketResponse)
def update_ticket(ticket_id: uuid.UUID, payload: TicketUpdate, db: Session = Depends(get_db)):
    ticket = _get_ticket_or_404(db, ticket_id)
    _validate_team_and_epic(db, payload.team_id, payload.epic_id)

    # Only advance modified_at when an actual field/state value changes.
    changed = (
        ticket.team_id != payload.team_id
        or ticket.epic_id != payload.epic_id
        or ticket.type != payload.type
        or ticket.state != payload.state
        or ticket.title != payload.title
        or ticket.body != payload.body
    )

    ticket.team_id = payload.team_id
    ticket.epic_id = payload.epic_id
    ticket.type = payload.type
    ticket.state = payload.state
    ticket.title = payload.title
    ticket.body = payload.body
    if changed:
        ticket.modified_at = utcnow()

    db.commit()
    db.refresh(ticket)
    return _to_response(db, ticket)


@router.patch("/{ticket_id}/state", response_model=TicketResponse)
def update_ticket_state(ticket_id: uuid.UUID, payload: TicketStateUpdate, db: Session = Depends(get_db)):
    """Used by drag-and-drop on the board; persists the new state immediately."""
    ticket = _get_ticket_or_404(db, ticket_id)
    if ticket.state != payload.state:
        ticket.state = payload.state
        ticket.modified_at = utcnow()
        db.commit()
        db.refresh(ticket)
    return _to_response(db, ticket)


@router.delete("/{ticket_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_ticket(ticket_id: uuid.UUID, db: Session = Depends(get_db)):
    ticket = _get_ticket_or_404(db, ticket_id)
    db.delete(ticket)  # comments cascade-delete
    db.commit()
    return None


# --- Comments (nested under a ticket) ---
@router.get("/{ticket_id}/comments", response_model=list[CommentResponse])
def list_comments(ticket_id: uuid.UUID, db: Session = Depends(get_db)):
    _get_ticket_or_404(db, ticket_id)
    comments = db.scalars(
        select(Comment).where(Comment.ticket_id == ticket_id).order_by(Comment.created_at.asc())
    ).all()
    return [
        CommentResponse(
            id=c.id,
            ticket_id=c.ticket_id,
            author_id=c.author_id,
            author_email=(db.get(User, c.author_id).email if db.get(User, c.author_id) else None),
            body=c.body,
            created_at=c.created_at,
        )
        for c in comments
    ]


@router.post("/{ticket_id}/comments", response_model=CommentResponse, status_code=status.HTTP_201_CREATED)
def add_comment(
    ticket_id: uuid.UUID,
    payload: CommentCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _get_ticket_or_404(db, ticket_id)
    # Adding a comment must NOT touch ticket.modified_at (no onupdate on the column).
    comment = Comment(ticket_id=ticket_id, author_id=user.id, body=payload.body)
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return CommentResponse(
        id=comment.id,
        ticket_id=comment.ticket_id,
        author_id=comment.author_id,
        author_email=user.email,
        body=comment.body,
        created_at=comment.created_at,
    )
