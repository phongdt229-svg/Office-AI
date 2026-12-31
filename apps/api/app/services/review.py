"""Duyệt nội dung, dùng chung cho web và Telegram."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.models import ContentItem, WorkflowRun, WorkspaceMember
from app.services import audit


def decide(db: Session, member: WorkspaceMember, content_id: uuid.UUID, approve: bool) -> bool:
    """False nếu nội dung không còn ở trạng thái chờ duyệt."""
    row = db.execute(
        update(ContentItem)
        .where(
            ContentItem.id == content_id,
            ContentItem.workspace_id == member.workspace_id,
            ContentItem.approval_status == "pending",
            ContentItem.video_url.is_not(None),
        )
        .values(approval_status="approved" if approve else "rejected")
        .returning(ContentItem.run_id)
    ).first()
    if row is None:
        db.rollback()
        return False
    if row.run_id:
        db.execute(
            update(WorkflowRun)
            .where(WorkflowRun.id == row.run_id)
            .values(status="completed" if approve else "rejected", completed_at=datetime.now(UTC))
        )
    audit.record(db, member, "approve_content" if approve else "reject_content", content_id)
    db.commit()
    return True
