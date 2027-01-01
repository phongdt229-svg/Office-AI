import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.deps import current_user
from app.core.security import (
    DUMMY_HASH,
    create_access_token,
    hash_refresh_token,
    new_refresh_token,
    password_hasher,
)
from app.models import LoginAttempt, RefreshToken, User, Workspace, WorkspaceMember
from app.schemas import LoginIn, MeOut, PasswordIn, RegisterIn, TokenOut, WorkspaceOut

router = APIRouter(prefix="/auth", tags=["auth"])
COOKIE_NAME = "refresh_token"
COOKIE_PATH = "/api/auth"
MAX_ATTEMPTS = 5
ATTEMPT_WINDOW = timedelta(minutes=15)


def count_attempt(db: Session, email: str) -> None:
    """Đếm trước khi kiểm tra mật khẩu, khoá theo email để request song song không lọt."""
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 1))"), {"k": email})
    since = datetime.now(UTC) - ATTEMPT_WINDOW
    recent = db.scalar(
        select(func.count())
        .select_from(LoginAttempt)
        .where(LoginAttempt.email == email, LoginAttempt.created_at >= since)
    )
    if recent >= MAX_ATTEMPTS:
        db.rollback()
        raise HTTPException(429, "Sai quá nhiều lần, hãy thử lại sau 15 phút")
    db.add(LoginAttempt(email=email))
    db.commit()


def clear_attempts(db: Session, email: str) -> None:
    db.execute(delete(LoginAttempt).where(LoginAttempt.email == email))


def issue_tokens(db: Session, response: Response, user_id: uuid.UUID) -> TokenOut:
    raw = new_refresh_token()
    lifetime = timedelta(days=settings.refresh_token_days)
    db.add(
        RefreshToken(
            user_id=user_id,
            token_hash=hash_refresh_token(raw),
            expires_at=datetime.now(UTC) + lifetime,
        )
    )
    db.commit()
    response.set_cookie(
        COOKIE_NAME,
        raw,
        max_age=int(lifetime.total_seconds()),
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )
    return TokenOut(access_token=create_access_token(user_id))


@router.post("/register", response_model=TokenOut, status_code=201)
def register(data: RegisterIn, response: Response, db: Session = Depends(get_db)):
    if not settings.allow_registration:
        raise HTTPException(403, "Đăng ký đang đóng, hãy nhờ quản trị viên thêm tài khoản")
    user = User(
        email=data.email.lower(),
        password_hash=password_hasher.hash(data.password),
        full_name=data.full_name,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        raise HTTPException(409, "Email đã được sử dụng") from None
    workspace = Workspace(name=data.workspace_name, owner_id=user.id)
    db.add(workspace)
    db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role="owner"))
    return issue_tokens(db, response, user.id)


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, response: Response, db: Session = Depends(get_db)):
    email = data.email.lower()
    count_attempt(db, email)
    user = db.scalar(select(User).where(User.email == email))
    valid = password_hasher.verify(data.password, user.password_hash if user else DUMMY_HASH)
    if not (user and valid and user.is_active):
        raise HTTPException(401, "Email hoặc mật khẩu không đúng")
    clear_attempts(db, email)
    user.last_login_at = datetime.now(UTC)
    return issue_tokens(db, response, user.id)


@router.post("/refresh", response_model=TokenOut)
def refresh(
    response: Response,
    refresh_token: str | None = Cookie(None),
    db: Session = Depends(get_db),
):
    expired = HTTPException(401, "Phiên đăng nhập đã hết hạn")
    if not refresh_token:
        raise expired
    now = datetime.now(UTC)
    # Thu hồi và kiểm tra trong một câu lệnh: một token chỉ đổi được một lần
    user_id = db.scalar(
        update(RefreshToken)
        .where(
            RefreshToken.token_hash == hash_refresh_token(refresh_token),
            RefreshToken.revoked_at.is_(None),
            RefreshToken.expires_at > now,
        )
        .values(revoked_at=now)
        .returning(RefreshToken.user_id)
    )
    user = db.get(User, user_id) if user_id else None
    if user is None or not user.is_active:
        raise expired
    return issue_tokens(db, response, user.id)


@router.post("/logout", status_code=204)
def logout(
    response: Response,
    refresh_token: str | None = Cookie(None),
    db: Session = Depends(get_db),
):
    if refresh_token:
        db.execute(
            update(RefreshToken)
            .where(
                RefreshToken.token_hash == hash_refresh_token(refresh_token),
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=datetime.now(UTC))
        )
        db.commit()
    response.delete_cookie(COOKIE_NAME, path=COOKIE_PATH)


@router.post("/password", response_model=TokenOut)
def change_password(
    data: PasswordIn,
    response: Response,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    count_attempt(db, user.email)
    if not password_hasher.verify(data.current_password, user.password_hash):
        raise HTTPException(400, "Mật khẩu hiện tại không đúng")
    clear_attempts(db, user.email)
    user.password_hash = password_hasher.hash(data.new_password)
    # Đăng xuất mọi thiết bị khác
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    return issue_tokens(db, response, user.id)


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    members = db.scalars(select(WorkspaceMember).where(WorkspaceMember.user_id == user.id))
    return MeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        workspaces=[
            WorkspaceOut(id=m.workspace_id, name=m.workspace.name, role=m.role) for m in members
        ],
    )
