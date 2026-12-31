"""Nhận liên kết và nút Duyệt/Huỷ bằng long polling: python -m app.telegram_bot"""

import logging
import time
import uuid

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core import db as database
from app.core.config import settings
from app.core.deps import ROLE_RANK
from app.models import ContentItem, NotificationChannel, User, WorkspaceMember
from app.services import review, telegram


def link_chat(db: Session, chat_id: str, code: str) -> bool:
    channel = db.scalar(
        select(NotificationChannel).where(NotificationChannel.address == f"pending:{code}")
    )
    if channel is None:
        return False
    db.execute(
        delete(NotificationChannel).where(
            NotificationChannel.workspace_id == channel.workspace_id,
            NotificationChannel.address == chat_id,
        )
    )
    channel.address, channel.is_enabled = chat_id, True
    db.commit()
    return True


def handle_decision(db: Session, chat_id: str, data: str) -> str:
    action, _, raw_id = data.partition(":")
    try:
        content_id = uuid.UUID(raw_id)
    except ValueError:
        return "Dữ liệu không hợp lệ"
    content = db.get(ContentItem, content_id)
    if content is None or action not in ("a", "r"):
        return "Không tìm thấy nội dung"
    channel = db.scalar(
        select(NotificationChannel).where(
            NotificationChannel.workspace_id == content.workspace_id,
            NotificationChannel.address == chat_id,
            NotificationChannel.is_enabled,
        )
    )
    # Quyền được kiểm tra lại mỗi lần bấm
    member = channel and db.get(WorkspaceMember, (content.workspace_id, channel.user_id))
    user = member and db.get(User, member.user_id)
    if not member or not user.is_active or ROLE_RANK[member.role] < ROLE_RANK["editor"]:
        return "Bạn không có quyền duyệt"
    if not review.decide(db, member, content_id, action == "a"):
        return "Nội dung đã được xử lý"
    return "Đã duyệt" if action == "a" else "Đã huỷ"


def handle(update: dict) -> None:
    with database.SessionLocal() as db:
        if query := update.get("callback_query"):
            chat_id = str(query["message"]["chat"]["id"])
            reply = handle_decision(db, chat_id, query.get("data", ""))
            telegram.call("answerCallbackQuery", callback_query_id=query["id"], text=reply)
        elif message := update.get("message"):
            chat_id = str(message["chat"]["id"])
            command, _, code = message.get("text", "").partition(" ")
            if command == "/start" and code and message["chat"].get("type") == "private":
                ok = link_chat(db, chat_id, code.strip())
                reply = "Đã liên kết thông báo." if ok else "Mã liên kết không đúng."
                telegram.call("sendMessage", chat_id=chat_id, text=reply)


def main() -> None:
    if not settings.telegram_bot_token:
        raise SystemExit("Chưa cấu hình TELEGRAM_BOT_TOKEN trong .env")
    offset = 0
    while True:
        result = telegram.call("getUpdates", offset=offset, timeout=30)
        if result is None:
            time.sleep(5)
            continue
        for item in result["result"]:
            offset = item["update_id"] + 1
            try:
                handle(item)
            except Exception:
                logging.exception("Lỗi xử lý update %s", item["update_id"])


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    main()
