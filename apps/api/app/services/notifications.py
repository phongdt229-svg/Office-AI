"""Thông báo trong ứng dụng web."""

import logging
import uuid

from sqlalchemy.orm import Session

from app.models import Notification

log = logging.getLogger(__name__)


def notify(
    db: Session, workspace_id: uuid.UUID, message: str, content_id: uuid.UUID | None = None
) -> None:
    """Ghi bằng phiên riêng: lỗi hay rollback ở đây không được đụng tới việc đang chạy."""
    try:
        with Session(db.get_bind()) as own:
            own.add(Notification(workspace_id=workspace_id, message=message, content_id=content_id))
            own.commit()
    except Exception:
        log.exception("Không ghi được thông báo")
