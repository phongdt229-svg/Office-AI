"""Duyệt nội dung, dùng chung cho các nơi cần duyệt."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import Agent, ContentItem, RunStep, WorkflowRun, WorkspaceMember
from app.services import audit


def release_agents(db: Session, run_id: uuid.UUID | None) -> None:
    """Người của run này thôi báo "chờ duyệt", trừ khi còn video khác của họ đang chờ."""
    still_waiting = (
        select(RunStep.agent_id)
        .join(WorkflowRun, WorkflowRun.id == RunStep.run_id)
        .where(WorkflowRun.status == "waiting_approval", RunStep.agent_id.is_not(None))
    )
    db.execute(
        update(Agent)
        .where(
            Agent.id.in_(select(RunStep.agent_id).where(RunStep.run_id == run_id)),
            Agent.status == "waiting_approval",
            Agent.id.not_in(still_waiting),
        )
        .values(status="idle", current_action="idle")
    )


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
    release_agents(db, row.run_id)
    audit.record(db, member, "approve_content" if approve else "reject_content", content_id)
    db.commit()
    return True
