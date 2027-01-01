"""Cổng duy nhất gọi AI: giữ chỗ ngân sách -> gọi -> ghi usage_logs."""

import uuid
from collections.abc import Callable
from datetime import datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session

from app.models import BudgetConfig, ModelPricing, UsageLog, WorkflowRun, Workspace
from app.services import notifications
from app.services.providers import Usage, get_provider

TZ = ZoneInfo("Asia/Ho_Chi_Minh")
MILLION = Decimal(1_000_000)
WARN_AT = Decimal("0.8")


class BudgetExceeded(Exception):
    pass


def cost_of(price: ModelPricing, usage: Usage) -> Decimal:
    total = (
        usage.input * price.input_price_per_million
        + usage.output * price.output_price_per_million
        + usage.cached * price.cached_price_per_million
    ) / MILLION
    return total.quantize(Decimal("0.000001"))


def get_price(db: Session, model: str) -> ModelPricing:
    price = db.scalar(select(ModelPricing).where(ModelPricing.model_name == model))
    if price is None:
        # Không có giá thì không kiểm soát được ngân sách, nên không cho gọi
        raise BudgetExceeded(f"Chưa có đơn giá cho model {model}")
    return price


def period_starts(now: datetime | None = None) -> tuple[datetime, datetime]:
    local = (now or datetime.now(TZ)).astimezone(TZ)
    day = local.replace(hour=0, minute=0, second=0, microsecond=0)
    return day, day.replace(day=1)


def spent_since(db: Session, workspace_id: uuid.UUID, since: datetime) -> Decimal:
    return db.scalar(
        select(func.coalesce(func.sum(UsageLog.cost_usd), 0)).where(
            UsageLog.workspace_id == workspace_id, UsageLog.created_at >= since
        )
    )


def reserve(
    db: Session,
    workspace_id: uuid.UUID,
    model: str,
    estimate: Usage,
    run_id: uuid.UUID | None = None,
    agent_id: uuid.UUID | None = None,
) -> UsageLog:
    amount = cost_of(get_price(db, model), estimate)
    # Khoá theo workspace đến hết transaction để nhiều worker không cùng vượt trần
    db.execute(
        text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 0))"), {"k": str(workspace_id)}
    )
    config = db.scalar(select(BudgetConfig).where(BudgetConfig.workspace_id == workspace_id))
    daily = config.daily_limit_usd if config else Decimal(5)
    monthly = config.monthly_limit_usd if config else Decimal(100)
    if config is None or config.auto_pause_on_limit:
        day, month = period_starts()
        for label, since, limit in (("ngày", day, daily), ("tháng", month, monthly)):
            if spent_since(db, workspace_id, since) + amount > limit:
                db.rollback()
                raise BudgetExceeded(f"Vượt hạn mức {label} ${limit}")
    log = UsageLog(
        workspace_id=workspace_id,
        run_id=run_id,
        agent_id=agent_id,
        model_name=model,
        cost_usd=amount,
        status="reserved",
    )
    db.add(log)
    db.commit()
    return log


def budget_limits(db: Session, workspace_id: uuid.UUID) -> tuple[Decimal, Decimal]:
    config = db.scalar(select(BudgetConfig).where(BudgetConfig.workspace_id == workspace_id))
    if config is None:
        return Decimal(5), Decimal(100)
    return config.daily_limit_usd, config.monthly_limit_usd


def warn_near_limit(db: Session, workspace_id: uuid.UUID, added: Decimal) -> None:
    """Báo một lần khi chi tiêu vừa vượt 80% hạn mức."""
    db.flush()
    day, month = period_starts()
    daily, monthly = budget_limits(db, workspace_id)
    for label, since, limit in (("ngày", day, daily), ("tháng", month, monthly)):
        spent = spent_since(db, workspace_id, since)
        threshold = limit * WARN_AT
        if limit > 0 and spent - added < threshold <= spent:
            notifications.notify(
                db, workspace_id, f"⚠️ Đã dùng ${spent:.2f} / ${limit} hạn mức {label}."
            )


def mode_of(db: Session, workspace_id: uuid.UUID) -> str:
    return db.scalar(select(Workspace.ai_mode).where(Workspace.id == workspace_id)) or "full"


def call[T](
    db: Session,
    workspace_id: uuid.UUID,
    model: str,
    estimate: Usage,
    request: Callable[..., tuple[T, Usage]],
    *,
    run_id: uuid.UUID | None = None,
    agent_id: uuid.UUID | None = None,
) -> T:
    log = reserve(db, workspace_id, model, estimate, run_id, agent_id)
    try:
        result, usage = request(get_provider(mode_of(db, workspace_id)), model)
    except Exception:
        db.delete(log)
        db.commit()
        raise
    log.cost_usd = cost_of(get_price(db, model), usage)
    log.input_units, log.output_units, log.cached_units = usage.input, usage.output, usage.cached
    log.status = "done"
    warn_near_limit(db, workspace_id, log.cost_usd)
    if run_id:
        db.execute(
            update(WorkflowRun)
            .where(WorkflowRun.id == run_id)
            .values(total_cost_usd=WorkflowRun.total_cost_usd + log.cost_usd)
        )
    db.commit()
    return result
