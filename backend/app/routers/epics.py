import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Epic, Team, Ticket, utcnow
from ..schemas import EpicCreate, EpicResponse, EpicUpdate

router = APIRouter(prefix="/api/epics", tags=["epics"], dependencies=[Depends(get_current_user)])


def _to_response(db: Session, epic: Epic) -> EpicResponse:
    ticket_count = db.scalar(select(func.count(Ticket.id)).where(Ticket.epic_id == epic.id)) or 0
    return EpicResponse(
        id=epic.id,
        team_id=epic.team_id,
        title=epic.title,
        description=epic.description,
        created_at=epic.created_at,
        modified_at=epic.modified_at,
        ticket_count=ticket_count,
    )


def _get_epic_or_404(db: Session, epic_id: uuid.UUID) -> Epic:
    epic = db.get(Epic, epic_id)
    if epic is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Epic not found")
    return epic


@router.get("", response_model=list[EpicResponse])
def list_epics(team_id: uuid.UUID | None = Query(default=None), db: Session = Depends(get_db)):
    stmt = select(Epic)
    if team_id is not None:
        stmt = stmt.where(Epic.team_id == team_id)
    epics = db.scalars(stmt.order_by(func.lower(Epic.title))).all()
    return [_to_response(db, e) for e in epics]


@router.post("", response_model=EpicResponse, status_code=status.HTTP_201_CREATED)
def create_epic(payload: EpicCreate, db: Session = Depends(get_db)):
    if db.get(Team, payload.team_id) is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Team does not exist")
    epic = Epic(team_id=payload.team_id, title=payload.title, description=payload.description)
    db.add(epic)
    db.commit()
    db.refresh(epic)
    return _to_response(db, epic)


@router.put("/{epic_id}", response_model=EpicResponse)
def update_epic(epic_id: uuid.UUID, payload: EpicUpdate, db: Session = Depends(get_db)):
    # The team of an epic cannot be changed; only title/description are editable.
    epic = _get_epic_or_404(db, epic_id)
    epic.title = payload.title
    epic.description = payload.description
    epic.modified_at = utcnow()
    db.commit()
    db.refresh(epic)
    return _to_response(db, epic)


@router.delete("/{epic_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_epic(epic_id: uuid.UUID, db: Session = Depends(get_db)):
    epic = _get_epic_or_404(db, epic_id)
    referenced = db.scalar(select(func.count(Ticket.id)).where(Ticket.epic_id == epic_id)) or 0
    if referenced:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete an epic that is still referenced by tickets",
        )
    db.delete(epic)
    db.commit()
    return None
