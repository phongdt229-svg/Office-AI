"""Đăng video lên mạng xã hội. Chỉ gọi API thật khi PUBLISH_LIVE=true."""

import uuid
from pathlib import Path

import httpx

from app.core.config import settings


class PublishError(Exception):
    pass


def _check(res: httpx.Response) -> dict:
    if res.is_error:
        # Không đưa URL vào lỗi vì có thể chứa token
        raise PublishError(f"HTTP {res.status_code}: {res.text[:300]}")
    return res.json() if res.content else {}


def fake(token: str, account_id: str, video: Path, caption: str) -> str:
    return f"fake-{uuid.uuid4().hex[:12]}"


def facebook(token: str, account_id: str, video: Path, caption: str) -> str:
    url = f"https://graph-video.facebook.com/{settings.facebook_api_version}/{account_id}/videos"
    with video.open("rb") as file:
        res = httpx.post(
            url,
            headers={"Authorization": f"Bearer {token}"},
            data={"description": caption},
            files={"source": ("video.mp4", file, "video/mp4")},
            timeout=600,
        )
    return _check(res)["id"]


def tiktok(token: str, account_id: str, video: Path, caption: str) -> str:
    size = video.stat().st_size
    if size > 64 * 1024 * 1024:
        raise PublishError("Video lớn hơn 64MB, chưa hỗ trợ chia nhỏ")
    init = _check(
        httpx.post(
            "https://open.tiktokapis.com/v2/post/publish/video/init/",
            headers={"Authorization": f"Bearer {token}"},
            json={
                # App chưa qua audit chỉ đăng được ở chế độ riêng tư
                "post_info": {"title": caption[:2200], "privacy_level": "SELF_ONLY"},
                "source_info": {
                    "source": "FILE_UPLOAD",
                    "video_size": size,
                    "chunk_size": size,
                    "total_chunk_count": 1,
                },
            },
            timeout=60,
        )
    )["data"]
    _check(
        httpx.put(
            init["upload_url"],
            content=video.read_bytes(),
            headers={"Content-Type": "video/mp4", "Content-Range": f"bytes 0-{size - 1}/{size}"},
            timeout=600,
        )
    )
    return init["publish_id"]


def get_publisher(platform: str):
    if not settings.publish_live:
        return fake
    return {"facebook": facebook, "tiktok": tiktok}[platform]
