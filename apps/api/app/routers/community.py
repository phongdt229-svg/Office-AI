"""Bình luận, phiên bản prompt, playground, audit log."""

import uuid
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_role
from app.core.search import apply_filters
from app.models import (
    Agent,
    AuditLog,
    CommentLog,
    ContentItem,
    PromptVersion,
    User,
    WorkspaceMember,
)
from app.routers.catalog import owned
from app.services import ai, audit, comments
from app.services.prompts import save_version
from app.services.providers import ProviderError, Usage, estimate_tokens

router = APIRouter(prefix="/workspaces/{workspace_id}", tags=["community"])
viewer, editor, admin = require_role("viewer"), require_role("editor"), require_role("admin")


class CommentIn(BaseModel):
    content_id: uuid.UUID
    platform: Literal["tiktok", "facebook"]
    external_comment_id: str = Field(min_length=1, max_length=150)
    author_name: str | None = Field(None, max_length=150)
    comment_text: str = Field(min_length=1, max_length=2000)


class CommentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    author_name: str | None
    comment_text: str
    intent_category: str | None
    ai_reply_text: str | None
    action_taken: str | None
    created_at: datetime


class ActionIn(BaseModel):
    action: Literal["replied", "hidden", "escalated_human", "ignored"]


class VersionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    version_number: int
    system_prompt: str
    change_note: str | None
    created_at: datetime


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    # Thử một prompt chưa lưu
    system_prompt: str | None = Field(None, max_length=20000)


@router.get("/comments", response_model=list[CommentOut])
def list_comments(
    q: str = Query("", max_length=100),
    since: AwareDatetime | None = None,
    until: AwareDatetime | None = None,
    m: WorkspaceMember = Depends(viewer),
    db: Session = Depends(get_db),
):
    query = select(CommentLog).join(ContentItem).where(ContentItem.workspace_id == m.workspace_id)
    columns = [CommentLog.comment_text, CommentLog.author_name, ContentItem.topic]
    query = apply_filters(query, CommentLog.created_at, columns, q, since, until)
    return db.scalars(query.order_by(CommentLog.created_at.desc()).limit(100)).all()


@router.post("/comments", response_model=CommentOut, status_code=201)
def add_comment(
    data: CommentIn, m: WorkspaceMember = Depends(editor), db: Session = Depends(get_db)
):
    content = owned(db, ContentItem, data.content_id, m.workspace_id)
    try:
        return comments.process(db, content, CommentLog(**data.model_dump()))
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Bình luận đã được ghi nhận") from None


@router.post("/comments/{comment_id}/action", status_code=204)
def act(
    comment_id: uuid.UUID,
    data: ActionIn,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    comment = db.scalar(
        select(CommentLog)
        .join(ContentItem)
        .where(CommentLog.id == comment_id, ContentItem.workspace_id == m.workspace_id)
    )
    if comment is None:
        raise HTTPException(404, "Không tìm thấy")
    comment.action_taken = data.action
    audit.record(db, m, f"comment_{data.action}", comment_id)
    db.commit()


@router.get("/agents/{agent_id}/versions", response_model=list[VersionOut])
def versions(
    agent_id: uuid.UUID, m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)
):
    owned(db, Agent, agent_id, m.workspace_id)
    return db.scalars(
        select(PromptVersion)
        .where(PromptVersion.agent_id == agent_id)
        .order_by(PromptVersion.version_number.desc())
    ).all()


@router.post("/agents/{agent_id}/versions/{number}/rollback", status_code=204)
def rollback(
    agent_id: uuid.UUID,
    number: int,
    m: WorkspaceMember = Depends(admin),
    db: Session = Depends(get_db),
):
    agent = owned(db, Agent, agent_id, m.workspace_id)
    version = db.scalar(
        select(PromptVersion).where(
            PromptVersion.agent_id == agent_id, PromptVersion.version_number == number
        )
    )
    if version is None:
        raise HTTPException(404, "Không tìm thấy phiên bản")
    agent.system_prompt = version.system_prompt
    save_version(db, agent, m.user_id, f"Khôi phục bản {number}")
    audit.record(db, m, "rollback_prompt", agent_id, version=number)
    db.commit()


@router.post("/agents/{agent_id}/chat")
def playground(
    agent_id: uuid.UUID,
    data: ChatIn,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    agent = owned(db, Agent, agent_id, m.workspace_id)
    system = data.system_prompt or agent.system_prompt
    prompt = f"{system}\n\nNgười dùng nói:\nCHỦ ĐỀ: {data.message}"
    schema = {
        "type": "object",
        "properties": {"reply": {"type": "string"}, "hook": {"type": "string"}},
        "required": ["reply"],
    }
    try:
        result = ai.call(
            db,
            m.workspace_id,
            agent.model_name,
            Usage(input=estimate_tokens(prompt), output=1500),
            lambda p, model: p.json_text(model, prompt, schema),
            agent_id=agent.id,
        )
    except ProviderError as e:
        raise HTTPException(502, str(e)) from e
    return {"reply": result.get("reply") or result.get("hook", "")}


@router.get("/audit-logs")
def audit_logs(
    since: AwareDatetime | None = None,
    until: AwareDatetime | None = None,
    m: WorkspaceMember = Depends(admin),
    db: Session = Depends(get_db),
):
    query = (
        select(AuditLog, User.full_name)
        .outerjoin(User, User.id == AuditLog.user_id)
        .where(AuditLog.workspace_id == m.workspace_id)
    )
    query = apply_filters(query, AuditLog.created_at, [], "", since, until)
    rows = db.execute(query.order_by(AuditLog.created_at.desc()).limit(200))
    return [
        {"action": log.action, "user": name, "target": log.target_entity, "at": log.created_at}
        for log, name in rows
    ]
