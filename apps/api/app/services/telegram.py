import logging
import uuid

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import NotificationChannel

log = logging.getLogger(__name__)


def call(method: str, **payload) -> dict | None:
    if not settings.telegram_bot_token:
        return None
    try:
        res = httpx.post(
            f"https://api.telegram.org/bot{settings.telegram_bot_token}/{method}",
            json=payload,
            timeout=40,
        )
        res.raise_for_status()
        return res.json()
    except httpx.HTTPError as e:
        # Không log URL vì chứa bot token
        log.warning("Telegram %s lỗi: %s", method, type(e).__name__)
        return None


def notify(
    db: Session, workspace_id: uuid.UUID, message: str, content_id: uuid.UUID | None = None
) -> None:
    """Thông báo lỗi không được làm hỏng pipeline."""
    chats = db.scalars(
        select(NotificationChannel.address).where(
            NotificationChannel.workspace_id == workspace_id,
            NotificationChannel.channel == "telegram",
            NotificationChannel.is_enabled,
        )
    )
    extra = {}
    if content_id:
        extra["reply_markup"] = {
            "inline_keyboard": [
                [
                    {"text": "✅ Duyệt", "callback_data": f"a:{content_id}"},
                    {"text": "❌ Huỷ", "callback_data": f"r:{content_id}"},
                ]
            ]
        }
    for chat_id in chats:
        call("sendMessage", chat_id=chat_id, text=message, **extra)
