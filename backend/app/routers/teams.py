import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Epic, Team, Ticket, User, utcnow
from ..schemas import TeamCreate, TeamResponse, TeamUpdate

router = APIRouter(prefix="/api/teams", tags=["teams"], dependencies=[Depends(get_current_user)])


def _to_response(db: Session, team: Team) -> TeamResponse:
    ticket_count = db.scalar(select(func.count(Ticket.id)).where(Ticket.team_id == team.id)) or 0
    epic_count = db.scalar(select(func.count(Epic.id)).where(Epic.team_id == team.id)) or 0
    return TeamResponse(
        id=team.id,
        name=team.name,
        created_at=team.created_at,
        modified_at=team.modified_at,
        ticket_count=ticket_count,
        epic_count=epic_count,
    )


def _get_team_or_404(db: Session, team_id: uuid.UUID) -> Team:
    team = db.get(Team, team_id)
    if team is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Team not found")
    return team


def _name_conflict(db: Session, name: str, exclude_id: uuid.UUID | None = None) -> bool:
    stmt = select(Team).where(func.lower(Team.name) == name.lower())
    if exclude_id is not None:
        stmt = stmt.where(Team.id != exclude_id)
    return db.scalar(stmt) is not None


@router.get("", response_model=list[TeamResponse])
def list_teams(db: Session = Depends(get_db)):
    teams = db.scalars(select(Team).order_by(func.lower(Team.name))).all()
    return [_to_response(db, t) for t in teams]


@router.post("", response_model=TeamResponse, status_code=status.HTTP_201_CREATED)
def create_team(payload: TeamCreate, db: Session = Depends(get_db)):
    if _name_conflict(db, payload.name):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Team name already exists")
    team = Team(name=payload.name)
    db.add(team)
    db.commit()
    db.refresh(team)
    return _to_response(db, team)


@router.put("/{team_id}", response_model=TeamResponse)
def rename_team(team_id: uuid.UUID, payload: TeamUpdate, db: Session = Depends(get_db)):
    team = _get_team_or_404(db, team_id)
    if _name_conflict(db, payload.name, exclude_id=team_id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Team name already exists")
    team.name = payload.name
    team.modified_at = utcnow()
    db.commit()
    db.refresh(team)
    return _to_response(db, team)


@router.delete("/{team_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_team(team_id: uuid.UUID, db: Session = Depends(get_db)):
    team = _get_team_or_404(db, team_id)
    has_tickets = db.scalar(select(func.count(Ticket.id)).where(Ticket.team_id == team_id)) or 0
    has_epics = db.scalar(select(func.count(Epic.id)).where(Epic.team_id == team_id)) or 0
    if has_tickets or has_epics:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete a team that still contains tickets or epics",
        )
    db.delete(team)
    db.commit()
    return None
