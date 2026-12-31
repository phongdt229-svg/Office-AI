"""Lưu file trên đĩa. Muốn dùng S3/R2 thì thay module này."""

import uuid
from pathlib import Path

from app.core.config import settings


def path_of(key: str) -> Path:
    root = settings.storage_dir.resolve()
    path = (root / key).resolve()
    if not path.is_relative_to(root):
        raise ValueError("Đường dẫn không hợp lệ")
    return path


def new_path(workspace_id: uuid.UUID, folder: str, suffix: str) -> tuple[str, Path]:
    key = f"{workspace_id}/{folder}/{uuid.uuid4().hex}{suffix}"
    path = path_of(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    return key, path


def save(workspace_id: uuid.UUID, folder: str, suffix: str, data: bytes) -> str:
    key, path = new_path(workspace_id, folder, suffix)
    path.write_bytes(data)
    return key
