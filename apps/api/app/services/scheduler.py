"""Lịch chạy tự động, do Celery Beat gọi mỗi phút."""

import uuid
from datetime import UTC, datetime
from zoneinfo import ZoneInfo

from croniter import croniter
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Schedule, Workflow
from app.services import ai, notifications
from app.services.providers import Usage
from app.workflows import content as pipeline


def next_run(expression: str, timezone: str, after: datetime) -> datetime:
    return croniter(expression, after.astimezone(ZoneInfo(timezone))).get_next(datetime)


def pick_topic(db: Session, schedule: Schedule, workspace_id: uuid.UUID) -> str:
    keywords = [k.strip() for k in (schedule.default_keywords or "").split("\n") if k.strip()]
    if schedule.input_mode == "keyword" and keywords:
        day = datetime.now(ZoneInfo(schedule.timezone)).toordinal()
        return keywords[day % len(keywords)]
    prompt = (
        "Đề xuất một chủ đề video ngắn bán hàng, khác các chủ đề đã làm.\n"
        f"Gợi ý lĩnh vực: {', '.join(keywords) or 'sản phẩm của cửa hàng'}\n"
        f"CHỦ ĐỀ: xu hướng ngày {datetime.now():%d/%m}"
    )
    schema = {
        "type": "object",
        "properties": {"topic": {"type": "string"}, "hook": {"type": "string"}},
        "required": ["topic"],
    }
    data = ai.call(
        db,
        workspace_id,
        settings.text_model,
        Usage(input=300, output=300),
        lambda p, m: p.json_text(m, prompt, schema),
    )
    return str(data.get("topic") or data.get("hook"))[:255]


def tick(db: Session, now: datetime | None = None) -> list[uuid.UUID]:
    """Trả về id nội dung vừa tạo."""
    now = now or datetime.now(UTC)
    due = db.scalars(
        select(Schedule)
        .where(Schedule.is_enabled, Schedule.next_run_at <= now)
        .with_for_update(skip_locked=True)
    ).all()
    claimed = []
    for schedule in due:
        # Dời lịch trước khi chạy: lỡ nhiều kỳ cũng chỉ chạy một lần
        schedule.next_run_at = next_run(schedule.cron_expression, schedule.timezone, now)
        claimed.append(schedule)
    db.commit()

    created = []
    for schedule in claimed:
        workspace_id = db.get(Workflow, schedule.workflow_id).workspace_id
        try:
            topic = pick_topic(db, schedule, workspace_id)
        except Exception as e:
            db.rollback()
            notifications.notify(
                db, workspace_id, f"⚠️ Lịch tự động không chạy được: {str(e)[:200]}"
            )
            continue
        created.append(pipeline.create_run(db, workspace_id, topic, triggered_by="schedule").id)
    return created
