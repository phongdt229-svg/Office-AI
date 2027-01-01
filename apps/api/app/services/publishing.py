"""Đăng nội dung đã duyệt, mỗi tài khoản đúng một lần."""

import logging
import uuid
from datetime import UTC, datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import ContentItem, Publication, SocialAccount
from app.services import crypto, notifications, publishers, storage

log = logging.getLogger(__name__)


def publish(db: Session, publication_id: uuid.UUID) -> None:
    # Chỉ một worker giành được quyền đăng
    claimed = db.execute(
        update(Publication)
        .where(Publication.id == publication_id, Publication.status == "pending")
        .values(status="publishing")
    ).rowcount
    db.commit()
    if not claimed:
        return
    publication = db.get(Publication, publication_id)
    content = db.get(ContentItem, publication.content_id)
    account = db.get(SocialAccount, publication.social_account_id)
    try:
        if content.approval_status != "approved" or not content.video_url:
            raise publishers.PublishError("Nội dung chưa được duyệt")
        caption = " ".join([content.caption or "", *content.hashtags]).strip()
        publication.external_post_id = publishers.get_publisher(account.platform)(
            crypto.decrypt(account.access_token_encrypted),
            account.external_id,
            storage.path_of(content.video_url),
            caption,
        )
        publication.status, publication.published_at = "published", datetime.now(UTC)
        publication.error_message = None
    except Exception as e:
        log.warning("Đăng bài lỗi: %s", type(e).__name__)
        # Không tự đăng lại: có thể nền tảng đã nhận video. Người dùng kiểm tra rồi bấm lại.
        publication.status, publication.error_message = "failed", str(e)[:500]
        notifications.notify(
            db,
            content.workspace_id,
            f"⚠️ Đăng '{content.topic}' lên {account.platform} thất bại.",
        )
    db.commit()


def queue_for_content(
    db: Session, content: ContentItem, account_ids: list[uuid.UUID]
) -> list[uuid.UUID]:
    """Tạo (hoặc mở lại nếu lỗi) bản ghi đăng; trả về id cần đẩy vào hàng đợi."""
    queued = []
    for account_id in account_ids:
        row = db.scalar(
            select(Publication).where(
                Publication.content_id == content.id,
                Publication.social_account_id == account_id,
            )
        )
        if row is None:
            row = Publication(content_id=content.id, social_account_id=account_id)
            db.add(row)
        elif row.status == "failed":
            row.status = "pending"
        elif row.status != "pending":
            continue
        db.flush()
        queued.append(row.id)
    db.commit()
    return queued
