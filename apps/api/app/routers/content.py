import secrets
import uuid
from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_role
from app.core.search import apply_filters
from app.models import (
    Agent,
    ContentItem,
    NotificationChannel,
    Product,
    RunStep,
    WorkflowRun,
    WorkspaceMember,
)
from app.routers.catalog import find_brand_kit, owned
from app.services import review, telegram
from app.worker import produce_content
from app.workflows import content as pipeline

router = APIRouter(prefix="/workspaces/{workspace_id}", tags=["content"])
viewer, editor = require_role("viewer"), require_role("editor")


class ContentIn(BaseModel):
    topic: str = Field(min_length=3, max_length=255)
    product_id: uuid.UUID | None = None
    agent_id: uuid.UUID | None = None


class SceneIn(BaseModel):
    voiceover_text: str = Field(min_length=1, max_length=600)
    visual_prompt: str = Field(min_length=1, max_length=1000)


class DecisionIn(BaseModel):
    approve: bool


class ContentOut(BaseModel):
    id: uuid.UUID
    topic: str | None
    status: str
    approval_status: str
    error: str | None
    cost_usd: Decimal
    script: dict | None
    caption: str | None
    hashtags: list[str]
    video: str | None
    created_at: datetime


def present(db: Session, items: list[ContentItem]) -> list[ContentOut]:
    run_ids = [i.run_id for i in items if i.run_id]
    runs = {r.id: r for r in db.scalars(select(WorkflowRun).where(WorkflowRun.id.in_(run_ids)))}
    errors = dict(
        db.execute(
            select(RunStep.run_id, RunStep.error_message)
            .where(RunStep.run_id.in_(run_ids), RunStep.status == "failed")
            .order_by(RunStep.started_at)
        ).all()
    )
    out = []
    for item in items:
        run = runs.get(item.run_id)
        status = run.status if run else "completed"
        out.append(
            ContentOut(
                id=item.id,
                topic=item.topic,
                status=status,
                approval_status=item.approval_status,
                error=errors.get(item.run_id) if status in ("failed", "paused_budget") else None,
                cost_usd=run.total_cost_usd if run else Decimal(0),
                script=item.script_json,
                caption=item.caption,
                hashtags=item.hashtags,
                video=item.video_url.split("/", 1)[1] if item.video_url else None,
                created_at=item.created_at,
            )
        )
    return out


def enqueue(db: Session, item: ContentItem, agent_id: uuid.UUID | None = None) -> None:
    try:
        produce_content.delay(str(item.id), str(agent_id) if agent_id else None)
    except Exception as e:
        pipeline.finish(db, item.run_id, "failed")
        raise HTTPException(503, "Hàng đợi chưa sẵn sàng (Redis)") from e


def restart(db: Session, item: ContentItem) -> None:
    """Chuyển run về running; chỉ một request thắng nếu bấm hai lần."""
    changed = db.execute(
        update(WorkflowRun)
        .where(WorkflowRun.id == item.run_id, WorkflowRun.status != "running")
        .values(status="running", completed_at=None)
    ).rowcount
    if not changed:
        db.rollback()
        raise HTTPException(409, "Nội dung đang được xử lý")


@router.get("/content", response_model=list[ContentOut])
def list_content(
    q: str = Query("", max_length=100),
    since: AwareDatetime | None = None,
    until: AwareDatetime | None = None,
    m: WorkspaceMember = Depends(viewer),
    db: Session = Depends(get_db),
):
    query = select(ContentItem).where(ContentItem.workspace_id == m.workspace_id)
    columns = [ContentItem.topic, ContentItem.caption]
    query = apply_filters(query, ContentItem.created_at, columns, q, since, until)
    items = db.scalars(query.order_by(ContentItem.created_at.desc()).limit(50)).all()
    return present(db, items)


@router.post("/content", response_model=ContentOut, status_code=202)
def create_content(
    data: ContentIn, m: WorkspaceMember = Depends(editor), db: Session = Depends(get_db)
):
    if data.product_id:
        owned(db, Product, data.product_id, m.workspace_id)
    if data.agent_id:
        owned(db, Agent, data.agent_id, m.workspace_id)
    item = pipeline.create_run(db, m.workspace_id, data.topic, data.product_id)
    enqueue(db, item, data.agent_id)
    db.expire_all()
    return present(db, [item])[0]


@router.post("/content/{content_id}/retry", status_code=202)
def retry(
    content_id: uuid.UUID, m: WorkspaceMember = Depends(editor), db: Session = Depends(get_db)
):
    item = owned(db, ContentItem, content_id, m.workspace_id)
    if item.approval_status != "pending":
        raise HTTPException(409, "Nội dung đã được duyệt hoặc từ chối")
    restart(db, item)
    db.commit()
    enqueue(db, item)


@router.put("/content/{content_id}/scenes/{index}", status_code=202)
def edit_scene(
    content_id: uuid.UUID,
    index: int,
    data: SceneIn,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    """Sửa một cảnh; chỉ cảnh đó phải tạo lại giọng đọc và hình."""
    item = owned(db, ContentItem, content_id, m.workspace_id)
    script = item.script_json
    if not script or not 0 <= index < len(script["scenes"]):
        raise HTTPException(404, "Không tìm thấy cảnh")
    kit = find_brand_kit(db, m.workspace_id)
    if kit and (found := pipeline.banned_in(data.voiceover_text, kit.banned_keywords)):
        raise HTTPException(422, f"Lời thoại chứa từ cấm: {', '.join(found)}")
    restart(db, item)
    scenes = [dict(s) for s in script["scenes"]]
    scenes[index].update(data.model_dump())
    item.script_json = {**script, "scenes": scenes}
    item.approval_status = "pending"
    item.video_url = None
    db.commit()
    enqueue(db, item)


@router.post("/content/{content_id}/decision", status_code=204)
def decision(
    content_id: uuid.UUID,
    data: DecisionIn,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    owned(db, ContentItem, content_id, m.workspace_id)
    if not review.decide(db, m, content_id, data.approve):
        raise HTTPException(409, "Nội dung không ở trạng thái chờ duyệt")


@router.post("/telegram/link")
def telegram_link(m: WorkspaceMember = Depends(editor), db: Session = Depends(get_db)):
    me = telegram.call("getMe")
    if me is None:
        raise HTTPException(503, "Chưa cấu hình TELEGRAM_BOT_TOKEN hoặc không gọi được Telegram")
    code = secrets.token_urlsafe(16)
    db.add(
        NotificationChannel(
            workspace_id=m.workspace_id,
            user_id=m.user_id,
            channel="telegram",
            address=f"pending:{code}",
            is_enabled=False,
        )
    )
    db.commit()
    return {"url": f"https://t.me/{me['result']['username']}?start={code}"}
