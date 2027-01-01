"""Catalog, ngân sách, pipeline (bộ giả lập AI + FFmpeg thật) và duyệt bài."""

import shutil
import threading
import uuid
from decimal import Decimal

import pytest
from sqlalchemy import func, select, text
from sqlalchemy.orm import sessionmaker

from app.core import db as database
from app.core.config import settings
from app.models import SceneAsset, UsageLog
from app.services import ai, notifications
from app.services.media import subtitle
from app.services.providers import Usage, parse_usage
from app.worker import celery
from app.workflows.content import Script, apply_pronunciation, find_banned
from tests.test_auth import register

needs_ffmpeg = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="cần FFmpeg")


@pytest.fixture(autouse=True)
def isolated(engine, tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "")
    monkeypatch.setattr(settings, "storage_dir", tmp_path)
    monkeypatch.setattr(database, "SessionLocal", sessionmaker(engine, expire_on_commit=False))
    monkeypatch.setitem(celery.conf, "task_always_eager", True)


def setup(client, email="a@example.com"):
    headers = register(client, email)
    workspace = client.get("/api/auth/me", headers=headers).json()["workspaces"][0]["id"]
    return headers, f"/api/workspaces/{workspace}", uuid.UUID(workspace)


def add_agent(client, headers, base):
    department = client.post(f"{base}/departments", json={"name": "Biên kịch"}, headers=headers)
    body = {
        "department_id": department.json()["id"],
        "name": "Lan",
        "role_title": "Biên kịch",
        "system_prompt": "Viết ngắn gọn",
        "model_name": "gemini-3.5-flash-lite",
    }
    res = client.post(f"{base}/agents", json=body, headers=headers)
    assert res.status_code == 201, res.text
    return body, res.json()["id"]


def test_catalog_crud_and_isolation(client_factory):
    a, b = client_factory(), client_factory()
    headers_a, base_a, _ = setup(a)
    headers_b, base_b, _ = setup(b, "b@example.com")
    body, agent_id = add_agent(a, headers_a, base_a)

    assert b.get(f"{base_b}/agents", headers=headers_b).json() == []
    # B không sửa/xoá được agent của A, không gắn được agent vào phòng ban của A
    assert b.put(f"{base_b}/agents/{agent_id}", json=body, headers=headers_b).status_code == 404
    assert b.delete(f"{base_b}/agents/{agent_id}", headers=headers_b).status_code == 404
    assert b.post(f"{base_b}/agents", json=body, headers=headers_b).status_code == 404
    bad = {**body, "model_name": "gemini-nano-banana-3"}
    assert a.post(f"{base_a}/agents", json=bad, headers=headers_a).status_code == 422
    assert a.delete(f"{base_a}/agents/{agent_id}", headers=headers_a).status_code == 204


def test_brand_kit_product_and_upload(client):
    headers, base, _ = setup(client)
    kit = {"brand_name": "Shop", "banned_keywords": ["cam kết"], "pronunciation_dict": {}}
    assert client.put(f"{base}/brand-kit", json=kit, headers=headers).status_code == 200
    assert client.get(f"{base}/brand-kit", headers=headers).json()["brand_name"] == "Shop"

    product = client.post(f"{base}/products", json={"name": "Áo"}, headers=headers).json()
    url = f"{base}/products/{product['id']}/media"
    bad = client.post(
        url, files={"file": ("a.exe", b"x", "application/x-msdownload")}, headers=headers
    )
    assert bad.status_code == 415
    fake = {"file": ("a.png", b"#EXTM3U", "image/png")}
    assert client.post(url, files=fake, headers=headers).status_code == 415
    image = b"\x89PNG\r\n\x1a\n"
    ok = client.post(url, files={"file": ("a.png", image, "image/png")}, headers=headers)
    key = ok.json()["media_assets"][0]
    assert client.get(f"{base}/files/{key.split('/', 1)[1]}", headers=headers).content == image
    assert client.get(f"{base}/files/%2e%2e/%2e%2e/.env", headers=headers).status_code == 404


def test_parse_usage_counts_thought_tokens_and_cache():
    body = {
        "usage": {
            "total_input_tokens": 100,
            "total_cached_tokens": 40,
            "total_output_tokens": 20,
            "total_thought_tokens": 22,
        }
    }
    assert parse_usage(body) == Usage(input=60, output=42, cached=40)


def test_text_helpers():
    script = Script(
        hook="Hàng Cam Kết",
        scenes=[{"visual_prompt": "a", "voiceover_text": "b", "duration_sec": 1}],
        caption="",
        hashtags=[],
    )
    assert find_banned(script, ["cam kết", "cam k", ""]) == ["cam kết"]
    assert apply_pronunciation("Mua ở shopee, CRM", {"Shopee": "Sóp-pi"}) == "Mua ở Sóp-pi, CRM"
    assert subtitle("một hai ba", 2).startswith("1\n00:00:00,000 --> 00:00:02,000")


def test_budget_blocks_calls_even_in_parallel(client, engine):
    headers, base, workspace = setup(client)
    make_session = sessionmaker(engine, expire_on_commit=False)
    estimate = Usage(output=100_000)  # 0.25 USD với flash-lite
    limit = {"daily_limit_usd": 1, "monthly_limit_usd": 100}
    assert client.put(f"{base}/budget", json=limit, headers=headers).status_code == 204
    outcomes = []

    def attempt():
        with make_session() as db:
            try:
                ai.reserve(db, workspace, "gemini-3.5-flash-lite", estimate)
                outcomes.append(True)
            except ai.BudgetExceeded:
                outcomes.append(False)

    threads = [threading.Thread(target=attempt) for _ in range(10)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert outcomes.count(True) == 4
    summary = client.get(f"{base}/costs", headers=headers).json()
    assert Decimal(str(summary["today_usd"])) == Decimal("1.0")


def test_failed_call_releases_reservation(client, engine):
    _, _, workspace = setup(client)
    with sessionmaker(engine)() as db:

        def fail(provider, model):
            raise RuntimeError("x")

        with pytest.raises(RuntimeError):
            ai.call(db, workspace, "gemini-3.5-flash-lite", Usage(output=1000), fail)
        assert db.scalar(select(func.count()).select_from(UsageLog)) == 0


@needs_ffmpeg
def test_pipeline_edit_one_scene_and_approve(client, engine):
    headers, base, workspace = setup(client)
    add_agent(client, headers, base)
    res = client.post(f"{base}/content", json={"topic": "Áo thun mùa hè"}, headers=headers)
    assert res.status_code == 202, res.text
    item = client.get(f"{base}/content", headers=headers).json()[0]
    assert item["status"] == "waiting_approval", item
    assert client.get(f"{base}/files/{item['video']}", headers=headers).content[4:8] == b"ftyp"
    assert Decimal(item["cost_usd"]) > 0

    with sessionmaker(engine)() as db:
        before = {(a.scene_index, a.asset_type): a.url for a in db.scalars(select(SceneAsset))}
    scene = {"voiceover_text": "Lời thoại mới hoàn toàn", "visual_prompt": "Cảnh 2 mới"}
    url = f"{base}/content/{item['id']}/scenes/1"
    assert client.put(url, json=scene, headers=headers).status_code == 202
    with sessionmaker(engine)() as db:
        after = {(a.scene_index, a.asset_type): a.url for a in db.scalars(select(SceneAsset))}
    assert {key[0] for key in after if after[key] != before[key]} == {1}

    decision = f"{base}/content/{item['id']}/decision"
    assert client.post(decision, json={"approve": True}, headers=headers).status_code == 204
    assert client.post(decision, json={"approve": False}, headers=headers).status_code == 409
    done = client.get(f"{base}/content", headers=headers).json()[0]
    assert (done["status"], done["approval_status"]) == ("completed", "approved")

    # Cùng chủ đề lần hai bị chặn
    client.post(f"{base}/content", json={"topic": "Áo thun mùa hè"}, headers=headers)
    duplicate = client.get(f"{base}/content", headers=headers).json()[0]
    assert duplicate["status"] == "failed" and "trùng" in duplicate["error"]


def test_pipeline_pauses_when_over_budget(client):
    headers, base, _ = setup(client)
    limit = {"daily_limit_usd": 0, "monthly_limit_usd": 0}
    client.put(f"{base}/budget", json=limit, headers=headers)
    client.post(f"{base}/content", json={"topic": "Chủ đề bất kỳ"}, headers=headers)
    item = client.get(f"{base}/content", headers=headers).json()[0]
    assert item["status"] == "paused_budget"
    assert "hạn mức" in item["error"]


def test_notifications_are_listed_and_marked_read(client, engine):
    headers, base, workspace = setup(client)
    other, other_base, _ = setup(client, "b@example.com")
    with sessionmaker(engine, expire_on_commit=False)() as db:
        notifications.notify(db, workspace, "Video đã xong")

    data = client.get(f"{base}/notifications", headers=headers).json()
    assert data["unread"] == 1
    assert data["items"][0]["message"] == "Video đã xong"
    # Không xem được thông báo của không gian khác
    assert client.get(f"{other_base}/notifications", headers=other).json()["items"] == []
    assert client.get(f"{base}/notifications", headers=other).status_code in (403, 404)
    assert client.post(f"{base}/notifications/read", headers=other).status_code in (403, 404)

    assert client.post(f"{base}/notifications/read", headers=headers).status_code == 204
    data = client.get(f"{base}/notifications", headers=headers).json()
    assert data["unread"] == 0 and data["items"][0]["unread"] is False


@needs_ffmpeg
def test_item_without_video_can_be_rejected_or_remade_but_not_approved(client, engine):
    headers, base, _ = setup(client)
    for topic in ("Bài mất video thứ nhất", "Đồng hồ dây da nâu"):
        client.post(f"{base}/content", json={"topic": topic}, headers=headers)
    with engine.begin() as conn:
        conn.execute(text("UPDATE content_items SET video_url = NULL"))
    first, second = (i["id"] for i in client.get(f"{base}/content", headers=headers).json())

    url = f"{base}/content/{first}"
    res = client.post(f"{url}/decision", json={"approve": True}, headers=headers)
    assert res.status_code == 409 and "chưa có video" in res.json()["detail"]
    assert client.post(f"{url}/retry", headers=headers).status_code == 202
    assert (
        client.post(f"{url}/decision", json={"approve": True}, headers=headers).status_code == 204
    )
    again = client.post(f"{url}/decision", json={"approve": True}, headers=headers)
    assert "đã được duyệt hoặc từ chối" in again.json()["detail"]

    url = f"{base}/content/{second}/decision"
    assert client.post(url, json={"approve": False}, headers=headers).status_code == 204
