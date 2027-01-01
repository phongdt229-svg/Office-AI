from datetime import datetime

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_role
from app.models import Notification, WorkspaceMember

router = APIRouter(prefix="/workspaces/{workspace_id}/notifications", tags=["notifications"])
viewer = require_role("viewer")


@router.get("")
def list_notifications(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    mine = Notification.workspace_id == m.workspace_id
    # Người mới vào không bị tính là chưa đọc những tin cũ
    seen: datetime = m.notifications_read_at or m.joined_at
    items = db.scalars(
        select(Notification).where(mine).order_by(Notification.created_at.desc()).limit(30)
    )
    return {
        "unread": db.scalar(select(func.count()).where(mine, Notification.created_at > seen)),
        "items": [
            {
                "id": n.id,
                "message": n.message,
                "content_id": n.content_id,
                "created_at": n.created_at,
                "unread": n.created_at > seen,
            }
            for n in items
        ],
    }


@router.post("/read", status_code=204)
def mark_read(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    m.notifications_read_at = func.now()
    db.add(m)
    db.commit()
