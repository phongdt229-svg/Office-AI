"""Lịch chạy, kênh đăng, lịch nội dung, chỉ số."""

import uuid
from datetime import UTC, datetime
from decimal import Decimal
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from croniter import croniter
from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_role
from app.models import (
    Analytics,
    ContentItem,
    Publication,
    Schedule,
    SocialAccount,
    Workflow,
    WorkflowRun,
    WorkspaceMember,
)
from app.routers.catalog import owned
from app.services import audit, crypto, publishing, scheduler
from app.worker import publish_content

router = APIRouter(prefix="/workspaces/{workspace_id}", tags=["growth"])
viewer, editor, admin = require_role("viewer"), require_role("editor"), require_role("admin")


class ScheduleIn(BaseModel):
    cron_expression: str
    timezone: str = Field("Asia/Ho_Chi_Minh", max_length=64)
    input_mode: Literal["auto", "keyword"] = "auto"
    default_keywords: str | None = Field(None, max_length=2000)
    is_enabled: bool = True


class ScheduleOut(ScheduleIn):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    next_run_at: datetime | None


class AccountIn(BaseModel):
    platform: Literal["tiktok", "facebook"]
    account_name: str = Field(min_length=1, max_length=150)
    external_id: str = Field(min_length=1, max_length=150, pattern=r"^[\w.-]+$")
    access_token: str = Field(min_length=1, max_length=2000)


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    platform: str
    account_name: str | None


class PublishIn(BaseModel):
    account_ids: list[uuid.UUID] = Field(min_length=1, max_length=10)


class PlanIn(BaseModel):
    scheduled_publish_at: AwareDatetime | None


class MetricsIn(BaseModel):
    platform: Literal["tiktok", "facebook"]
    views: int = Field(0, ge=0, le=2_000_000_000)
    likes: int = Field(0, ge=0, le=2_000_000_000)
    comments: int = Field(0, ge=0, le=2_000_000_000)
    shares: int = Field(0, ge=0, le=2_000_000_000)
    link_clicks: int = Field(0, ge=0, le=2_000_000_000)


def workflow_of(db: Session, workspace_id: uuid.UUID) -> Workflow:
    workflow = db.scalar(select(Workflow).where(Workflow.workspace_id == workspace_id).limit(1))
    if workflow is None:
        workflow = Workflow(workspace_id=workspace_id, name="Sản xuất video")
        db.add(workflow)
        db.flush()
    return workflow


def apply_schedule(schedule: Schedule, data: ScheduleIn) -> None:
    if len(data.cron_expression.split()) != 5 or not croniter.is_valid(data.cron_expression):
        raise HTTPException(422, "Biểu thức cron không hợp lệ")
    try:
        ZoneInfo(data.timezone)
    except (ZoneInfoNotFoundError, ValueError, OSError):
        raise HTTPException(422, "Múi giờ không hợp lệ") from None
    for key, value in data.model_dump().items():
        setattr(schedule, key, value)
    try:
        schedule.next_run_at = scheduler.next_run(
            data.cron_expression, data.timezone, datetime.now(UTC)
        )
    except ValueError:  # ví dụ ngày 31/02: đúng cú pháp nhưng không bao giờ đến
        raise HTTPException(422, "Biểu thức cron không bao giờ chạy") from None


def find_schedule(db: Session, item_id: uuid.UUID, workspace_id: uuid.UUID) -> Schedule:
    item = db.scalar(
        select(Schedule)
        .join(Workflow)
        .where(Schedule.id == item_id, Workflow.workspace_id == workspace_id)
    )
    if item is None:
        raise HTTPException(404, "Không tìm thấy")
    return item


@router.get("/schedules", response_model=list[ScheduleOut])
def list_schedules(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    return db.scalars(
        select(Schedule).join(Workflow).where(Workflow.workspace_id == m.workspace_id)
    ).all()


@router.post("/schedules", response_model=ScheduleOut, status_code=201)
def create_schedule(
    data: ScheduleIn, m: WorkspaceMember = Depends(admin), db: Session = Depends(get_db)
):
    schedule = Schedule(workflow_id=workflow_of(db, m.workspace_id).id)
    apply_schedule(schedule, data)
    db.add(schedule)
    db.flush()
    audit.record(db, m, "create_schedule", schedule.id)
    db.commit()
    return schedule


@router.delete("/schedules/{item_id}", status_code=204)
def delete_schedule(
    item_id: uuid.UUID, m: WorkspaceMember = Depends(admin), db: Session = Depends(get_db)
):
    db.delete(find_schedule(db, item_id, m.workspace_id))
    audit.record(db, m, "delete_schedule", item_id)
    db.commit()


@router.get("/social-accounts", response_model=list[AccountOut])
def list_accounts(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    return db.scalars(
        select(SocialAccount).where(
            SocialAccount.workspace_id == m.workspace_id, SocialAccount.is_connected
        )
    ).all()


@router.post("/social-accounts", response_model=AccountOut, status_code=201)
def add_account(
    data: AccountIn, m: WorkspaceMember = Depends(admin), db: Session = Depends(get_db)
):
    account = SocialAccount(
        workspace_id=m.workspace_id,
        platform=data.platform,
        account_name=data.account_name,
        external_id=data.external_id,
        access_token_encrypted=crypto.encrypt(data.access_token),
    )
    db.add(account)
    db.flush()
    audit.record(db, m, "connect_account", account.id, platform=data.platform)
    db.commit()
    return account


@router.delete("/social-accounts/{item_id}", status_code=204)
def remove_account(
    item_id: uuid.UUID, m: WorkspaceMember = Depends(admin), db: Session = Depends(get_db)
):
    account = owned(db, SocialAccount, item_id, m.workspace_id)
    # Giữ bản ghi để còn lịch sử đăng, xoá token
    account.is_connected, account.access_token_encrypted = False, ""
    audit.record(db, m, "disconnect_account", item_id)
    db.commit()


@router.post("/content/{content_id}/publish", status_code=202)
def publish(
    content_id: uuid.UUID,
    data: PublishIn,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    content = owned(db, ContentItem, content_id, m.workspace_id)
    if content.approval_status != "approved":
        raise HTTPException(409, "Chỉ đăng được nội dung đã duyệt")
    for account_id in data.account_ids:
        if not owned(db, SocialAccount, account_id, m.workspace_id).is_connected:
            raise HTTPException(409, "Kênh đã ngắt kết nối")
    queued = publishing.queue_for_content(db, content, data.account_ids)
    audit.record(db, m, "publish_content", content_id)
    db.commit()
    for publication_id in queued:
        publish_content.delay(str(publication_id))
    return {"queued": len(queued)}


@router.put("/content/{content_id}/plan", status_code=204)
def plan(
    content_id: uuid.UUID,
    data: PlanIn,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    content = owned(db, ContentItem, content_id, m.workspace_id)
    content.scheduled_publish_at = data.scheduled_publish_at
    db.commit()


@router.get("/calendar")
def calendar(
    start: AwareDatetime,
    end: AwareDatetime,
    m: WorkspaceMember = Depends(viewer),
    db: Session = Depends(get_db),
):
    when = func.coalesce(ContentItem.scheduled_publish_at, ContentItem.created_at)
    rows = db.execute(
        select(ContentItem, when)
        .where(ContentItem.workspace_id == m.workspace_id, when >= start, when < end)
        .order_by(when)
    )
    published = db.execute(
        select(Publication.content_id, SocialAccount.platform, Publication.status)
        .join(SocialAccount)
        .where(SocialAccount.workspace_id == m.workspace_id)
    ).all()
    return [
        {
            "id": item.id,
            "topic": item.topic,
            "at": at,
            "planned": item.scheduled_publish_at is not None,
            "approval_status": item.approval_status,
            "publications": [
                {"platform": p.platform, "status": p.status}
                for p in published
                if p.content_id == item.id
            ],
        }
        for item, at in rows
    ]


@router.put("/content/{content_id}/metrics", status_code=204)
def put_metrics(
    content_id: uuid.UUID,
    data: MetricsIn,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    """Nhập tay; kéo tự động cần quyền API của từng nền tảng."""
    owned(db, ContentItem, content_id, m.workspace_id)
    row = db.scalar(
        select(Analytics).where(
            Analytics.content_id == content_id, Analytics.platform == data.platform
        )
    ) or Analytics(content_id=content_id, platform=data.platform)
    for key, value in data.model_dump().items():
        setattr(row, key, value)
    row.synced_at = datetime.now(UTC)
    db.add(row)
    db.commit()


@router.get("/analytics")
def analytics(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    rows = db.execute(
        select(
            ContentItem.id,
            ContentItem.topic,
            ContentItem.created_at,
            func.coalesce(WorkflowRun.total_cost_usd, 0).label("cost"),
            func.coalesce(func.sum(Analytics.views), 0).label("views"),
            func.coalesce(func.sum(Analytics.likes), 0).label("likes"),
            func.coalesce(func.sum(Analytics.comments), 0).label("comments"),
            func.coalesce(func.sum(Analytics.shares), 0).label("shares"),
        )
        .outerjoin(WorkflowRun, WorkflowRun.id == ContentItem.run_id)
        .outerjoin(Analytics, Analytics.content_id == ContentItem.id)
        .where(
            ContentItem.workspace_id == m.workspace_id, ContentItem.approval_status == "approved"
        )
        .group_by(ContentItem.id, WorkflowRun.total_cost_usd)
        .order_by(func.coalesce(func.sum(Analytics.views), 0).desc())
    ).all()
    return [
        {
            **row._asdict(),
            "cost_per_1000_views": (row.cost * 1000 / row.views).quantize(Decimal("0.0001"))
            if row.views
            else None,
        }
        for row in rows
    ]
