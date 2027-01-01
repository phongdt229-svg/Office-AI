import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import throttle
from app.core.config import settings
from app.core.db import get_db
from app.core.deps import current_user
from app.core.security import (
    DEVICE_DAYS,
    DUMMY_HASH,
    create_access_token,
    create_device_token,
    device_id,
    hash_refresh_token,
    new_refresh_token,
    password_hasher,
)
from app.models import RefreshToken, User, Workspace, WorkspaceMember
from app.schemas import LoginIn, MeOut, PasswordIn, RegisterIn, TokenOut, WorkspaceOut

router = APIRouter(prefix="/auth", tags=["auth"])
COOKIE_NAME = "refresh_token"
COOKIE_PATH = "/api/auth"
DEVICE_COOKIE = "device"
MAX_ATTEMPTS = 5
# Có IP đáng tin: trần cho mỗi IP và cho mỗi email (chống dò từ nhiều IP)
IP_ATTEMPTS, EMAIL_ATTEMPTS = 30, 100
# Không có IP đáng tin: một trần chung cho mọi trình duyệt lạ
GLOBAL_ATTEMPTS = 200
IP_REGISTRATIONS = 10
# Nhiều tab cùng đổi một token trong khoảng này thì chưa coi là token bị đánh cắp
REUSE_GRACE = timedelta(seconds=10)


def set_cookie(response: Response, name: str, value: str, max_age: timedelta) -> None:
    response.set_cookie(
        name,
        value,
        max_age=int(max_age.total_seconds()),
        path=COOKIE_PATH,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )


def count_login(db: Session, email: str, ip: str | None, device: str | None):
    """Trả về (bộ đếm riêng cần xoá, lần thử cần gỡ khỏi bộ đếm chung) nếu đăng nhập đúng."""
    if device:
        own = f"login:{email}:device:{device}"
        throttle.hit(db, own, MAX_ATTEMPTS)
        return own, []
    if ip:
        own = f"login:{email}:ip:{ip}"
        shared = [(f"login-ip:{ip}", IP_ATTEMPTS), (f"login:{email}:all", EMAIL_ATTEMPTS)]
    else:
        own = f"login:{email}"
        shared = [("login-all", GLOBAL_ATTEMPTS)]
    throttle.hit(db, own, MAX_ATTEMPTS)
    return own, [throttle.hit(db, key, limit) for key, limit in shared]


def revoke_sessions(db: Session, user_id: uuid.UUID) -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
    )
    db.execute(update(User).where(User.id == user_id).values(token_version=User.token_version + 1))


def issue_tokens(db: Session, response: Response, user: User) -> TokenOut:
    raw = new_refresh_token()
    lifetime = timedelta(days=settings.refresh_token_days)
    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_refresh_token(raw),
            expires_at=datetime.now(UTC) + lifetime,
        )
    )
    db.commit()
    db.refresh(user, ["token_version"])
    set_cookie(response, COOKIE_NAME, raw, lifetime)
    return TokenOut(access_token=create_access_token(user.id, user.token_version))


def remember_device(response: Response, email: str) -> None:
    set_cookie(response, DEVICE_COOKIE, create_device_token(email), timedelta(days=DEVICE_DAYS))


@router.post("/register", response_model=TokenOut, status_code=201)
def register(data: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)):
    if not settings.allow_registration:
        raise HTTPException(403, "Đăng ký đang đóng, hãy nhờ quản trị viên thêm tài khoản")
    ip = throttle.client_ip(request)
    key, limit = (f"register:{ip}", IP_REGISTRATIONS) if ip else ("register-all", None)
    throttle.hit(db, key, limit or settings.register_hourly_limit, timedelta(hours=1))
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
    remember_device(response, user.email)
    return issue_tokens(db, response, user)


@router.post("/login", response_model=TokenOut)
def login(
    data: LoginIn,
    request: Request,
    response: Response,
    device: str | None = Cookie(None),
    db: Session = Depends(get_db),
):
    email = data.email.lower()
    known = device_id(device, email)
    own, shared = count_login(db, email, throttle.client_ip(request), known)
    user = db.scalar(select(User).where(User.email == email))
    valid = password_hasher.verify(data.password, user.password_hash if user else DUMMY_HASH)
    if not (user and valid and user.is_active):
        raise HTTPException(401, "Email hoặc mật khẩu không đúng")
    throttle.clear(db, own)
    for attempt_id in shared:
        throttle.forgive(db, attempt_id)
    user.last_login_at = datetime.now(UTC)
    if not known:
        remember_device(response, email)
    return issue_tokens(db, response, user)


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
    token_hash = hash_refresh_token(refresh_token)
    # Thu hồi và kiểm tra trong một câu lệnh: một token chỉ đổi được một lần
    user_id = db.scalar(
        update(RefreshToken)
        .where(
            RefreshToken.token_hash == token_hash,
            RefreshToken.revoked_at.is_(None),
            RefreshToken.expires_at > now,
        )
        .values(revoked_at=now, rotated_at=now)
        .returning(RefreshToken.user_id)
    )
    if user_id is None:
        # Token đã đổi từ lâu mà được dùng lại: coi là bị đánh cắp, đăng xuất mọi nơi
        owner = db.scalar(
            select(RefreshToken.user_id).where(
                RefreshToken.token_hash == token_hash,
                RefreshToken.rotated_at < now - REUSE_GRACE,
            )
        )
        if owner:
            revoke_sessions(db, owner)
            db.commit()
        raise expired
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise expired
    return issue_tokens(db, response, user)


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
    key = f"password:{user.id}"
    throttle.hit(db, key, MAX_ATTEMPTS)
    if not password_hasher.verify(data.current_password, user.password_hash):
        raise HTTPException(400, "Mật khẩu hiện tại không đúng")
    throttle.clear(db, key)
    user.password_hash = password_hasher.hash(data.new_password)
    # Đăng xuất mọi thiết bị khác, kể cả access token còn hạn
    revoke_sessions(db, user.id)
    return issue_tokens(db, response, user)


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    members = db.scalars(select(WorkspaceMember).where(WorkspaceMember.user_id == user.id)).all()

    def out(invited: bool) -> list[WorkspaceOut]:
        return [
            WorkspaceOut(id=m.workspace_id, name=m.workspace.name, role=m.role)
            for m in members
            if m.invited == invited
        ]

    return MeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        workspaces=out(False),
        invitations=out(True),
    )
