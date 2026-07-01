import logging
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..config import get_settings
from ..database import get_db
from ..deps import get_current_user
from ..email import send_verification_email
from ..models import EmailVerificationToken, User, utcnow
from ..schemas import (
    LoginRequest,
    ResendRequest,
    SignupRequest,
    TokenResponse,
    UserResponse,
)
from ..security import (
    create_access_token,
    generate_verification_token,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])
log = logging.getLogger("app.auth")
settings = get_settings()


def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _issue_verification_token(db: Session, user: User) -> str:
    # Issuing a new token invalidates earlier unused tokens.
    db.execute(
        delete(EmailVerificationToken).where(
            EmailVerificationToken.user_id == user.id,
            EmailVerificationToken.used_at.is_(None),
        )
    )
    token_value = generate_verification_token()
    token = EmailVerificationToken(
        user_id=user.id,
        token=token_value,
        expires_at=utcnow() + timedelta(hours=settings.verification_token_ttl_hours),
    )
    db.add(token)
    db.flush()
    return token_value


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    email = _normalize_email(payload.email)
    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    user = User(email=email, password_hash=hash_password(payload.password), email_verified=False)
    db.add(user)
    db.flush()

    token = _issue_verification_token(db, user)
    db.commit()

    try:
        send_verification_email(email, token)
    except Exception:  # pragma: no cover - depends on SMTP availability
        log.exception("Failed to send verification email to %s", email)
        # Account is created; user can resend. Surface a soft error.
        return {
            "message": "Account created, but the verification email could not be sent. "
            "Please use 'resend verification email'."
        }

    return {"message": "Account created. Check your email to verify your account."}


@router.post("/verify")
def verify(token: str, db: Session = Depends(get_db)):
    record = db.scalar(
        select(EmailVerificationToken).where(EmailVerificationToken.token == token)
    )
    if record is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid verification token")
    if record.used_at is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verification token already used")
    if record.expires_at < utcnow():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verification token has expired")

    user = db.get(User, record.user_id)
    if user is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account no longer exists")

    user.email_verified = True
    record.used_at = utcnow()
    db.commit()
    return {"message": "Email verified. You can now log in."}


@router.post("/resend", status_code=status.HTTP_202_ACCEPTED)
def resend(payload: ResendRequest, db: Session = Depends(get_db)):
    email = _normalize_email(payload.email)
    user = db.scalar(select(User).where(User.email == email))

    # Always respond the same way to avoid leaking which emails are registered.
    generic = {"message": "If the account exists and is unverified, a new email has been sent."}
    if user is None or user.email_verified:
        return generic

    token = _issue_verification_token(db, user)
    db.commit()
    try:
        send_verification_email(email, token)
    except Exception:  # pragma: no cover
        log.exception("Failed to resend verification email to %s", email)
    return generic


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = _normalize_email(payload.email)
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.email_verified:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Email not verified")

    return TokenResponse(access_token=create_access_token(user.id))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout():
    # Stateless bearer tokens: the client discards the token. Endpoint provided
    # for symmetry and future session-revocation support.
    return None


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)):
    return user
