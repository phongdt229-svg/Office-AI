import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

from app.core.config import settings

password_hasher = PasswordHash.recommended()
# Dùng khi email không tồn tại, để thời gian phản hồi không tiết lộ tài khoản
DUMMY_HASH = password_hasher.hash("dummy-password")
DEVICE_DAYS = 180


def create_access_token(user_id: uuid.UUID, version: int) -> str:
    now = datetime.now(UTC)
    payload = {
        "sub": str(user_id),
        "ver": version,
        "iat": now,
        "exp": now + timedelta(minutes=settings.access_token_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def decode_access_token(token: str) -> tuple[uuid.UUID, int]:
    payload = jwt.decode(
        token, settings.jwt_secret, algorithms=["HS256"], options={"require": ["sub", "exp"]}
    )
    return uuid.UUID(payload["sub"]), payload.get("ver", 0)


def create_device_token(email: str) -> str:
    """Đánh dấu trình duyệt đã từng đăng nhập đúng, để người lạ không khoá được chủ tài khoản."""
    payload = {
        "typ": "device",
        "sub": email,
        "jti": secrets.token_urlsafe(12),
        "exp": datetime.now(UTC) + timedelta(days=DEVICE_DAYS),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def device_id(token: str | None, email: str) -> str | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.InvalidTokenError:
        return None
    if payload.get("typ") != "device" or payload.get("sub") != email:
        return None
    return payload.get("jti")


def new_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
