"""Giới hạn số lần thử đăng nhập và đăng ký."""

import hashlib
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, Request
from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import LoginAttempt


def client_ip(request: Request) -> str | None:
    """Chỉ tin IP khi có reverse proxy ghi đè X-Forwarded-For; không thì client tự giả được."""
    if not settings.trust_proxy_ip or request.client is None:
        return None
    return request.client.host


def _digest(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def hit(db: Session, key: str, limit: int, window: timedelta = timedelta(minutes=15)) -> int:
    """Ghi một lần thử rồi mới xử lý, khoá theo key để request song song không lọt."""
    digest = _digest(key)
    db.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 1))"), {"k": digest})
    since = datetime.now(UTC) - window
    db.execute(
        delete(LoginAttempt).where(LoginAttempt.email == digest, LoginAttempt.created_at < since)
    )
    recent = db.scalar(
        select(func.count()).select_from(LoginAttempt).where(LoginAttempt.email == digest)
    )
    if recent >= limit:
        db.rollback()
        minutes = int(window.total_seconds() // 60)
        raise HTTPException(429, f"Thử quá nhiều lần, hãy thử lại sau {minutes} phút")
    attempt = LoginAttempt(email=digest)
    db.add(attempt)
    db.flush()
    attempt_id = attempt.id
    db.commit()
    return attempt_id


def clear(db: Session, key: str) -> None:
    db.execute(delete(LoginAttempt).where(LoginAttempt.email == _digest(key)))


def forgive(db: Session, attempt_id: int) -> None:
    """Gỡ đúng một lần thử khỏi bộ đếm dùng chung, khi lần đó thành công."""
    db.execute(delete(LoginAttempt).where(LoginAttempt.id == attempt_id))
