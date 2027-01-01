from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.deps import require_role
from app.models import Agent, BudgetConfig, Department, UsageLog, Workspace, WorkspaceMember
from app.services import ai, audit
from app.services.providers import Usage

router = APIRouter(prefix="/workspaces/{workspace_id}", tags=["costs"])

# Token ước tính cho một video 3-5 cảnh
VIDEO_ESTIMATE = {
    "script": Usage(input=1500, output=1200),
    "tts": Usage(input=300, output=1000),
    "images": Usage(input=400, output=4500),
    "embedding": Usage(input=100),
}


class BudgetIn(BaseModel):
    daily_limit_usd: Decimal = Field(ge=0, le=100000)
    monthly_limit_usd: Decimal = Field(ge=0, le=1000000)
    auto_pause_on_limit: bool = True


class AiModeIn(BaseModel):
    ai_mode: Literal["fake", "script", "full"]


# Những phần thật sự gọi Gemini ở mỗi mức
PAID = {"fake": (), "script": ("script", "embedding"), "full": tuple(VIDEO_ESTIMATE)}


def estimate_video(db: Session, mode: str) -> Decimal:
    # Không có key thì mọi mức đều giả lập, vẫn tính giá để thử hạn mức
    paid = PAID[mode] if settings.use_gemini else tuple(VIDEO_ESTIMATE)
    models = {
        "script": settings.text_model,
        "tts": settings.tts_model,
        "images": settings.image_model,
        "embedding": settings.embed_model,
    }
    return sum(
        (ai.cost_of(ai.get_price(db, models[k]), VIDEO_ESTIMATE[k]) for k in paid),
        Decimal(0),
    )


def model_tips(db: Session, workspace_id) -> list[str]:
    """Nhắc khi nhân viên làm việc đơn giản đang dùng model đắt."""
    simple = ("hashtag", "caption", "phân loại", "trả lời bình luận", "tóm tắt")
    agents = db.scalars(
        select(Agent)
        .join(Department)
        .where(Department.workspace_id == workspace_id, Agent.model_name == settings.deep_model)
    )
    return [
        f"{a.name} ({a.role_title}) đang dùng model đắt cho việc đơn giản. "
        "Đổi sang 'Nhanh, tiết kiệm' để giảm chi phí."
        for a in agents
        if any(word in f"{a.role_title} {a.system_prompt}".lower() for word in simple)
    ]


@router.get("/costs")
def cost_summary(
    m: WorkspaceMember = Depends(require_role("viewer")), db: Session = Depends(get_db)
):
    day, month = ai.period_starts()
    mode = ai.mode_of(db, m.workspace_id)
    config = db.scalar(select(BudgetConfig).where(BudgetConfig.workspace_id == m.workspace_id))
    rows = db.execute(
        select(Agent.name, Department.name, func.sum(UsageLog.cost_usd))
        .select_from(UsageLog)
        .outerjoin(Agent, Agent.id == UsageLog.agent_id)
        .outerjoin(Department, Department.id == Agent.department_id)
        .where(UsageLog.workspace_id == m.workspace_id, UsageLog.created_at >= month)
        .group_by(Agent.id, Agent.name, Department.name)
        .order_by(func.sum(UsageLog.cost_usd).desc())
    )
    return {
        "today_usd": ai.spent_since(db, m.workspace_id, day),
        "month_usd": ai.spent_since(db, m.workspace_id, month),
        "daily_limit_usd": config.daily_limit_usd if config else Decimal(5),
        "monthly_limit_usd": config.monthly_limit_usd if config else Decimal(100),
        "auto_pause_on_limit": config.auto_pause_on_limit if config else True,
        "estimate_per_video_usd": estimate_video(db, mode),
        "ai_mode": mode,
        "has_gemini": settings.use_gemini,
        # video (giọng đọc, hình) đang giả
        "simulated": not settings.use_gemini or mode != "full",
        "tips": model_tips(db, m.workspace_id),
        "by_agent": [
            {"agent": agent or "Hệ thống", "department": dept or "", "cost_usd": cost}
            for agent, dept, cost in rows
        ],
    }


@router.put("/ai-mode", status_code=204)
def put_ai_mode(
    data: AiModeIn,
    m: WorkspaceMember = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    db.get(Workspace, m.workspace_id).ai_mode = data.ai_mode
    audit.record(db, m, "update_ai_mode", **data.model_dump())
    db.commit()


@router.put("/budget", status_code=204)
def put_budget(
    data: BudgetIn,
    m: WorkspaceMember = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    config = db.scalar(
        select(BudgetConfig).where(BudgetConfig.workspace_id == m.workspace_id)
    ) or BudgetConfig(workspace_id=m.workspace_id)
    for key, value in data.model_dump().items():
        setattr(config, key, value)
    db.add(config)
    audit.record(db, m, "update_budget", **data.model_dump(mode="json"))
    db.commit()
