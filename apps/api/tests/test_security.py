"""Đổi mật khẩu, giới hạn đăng nhập, thành viên, từ khoá cấm."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import NotificationChannel
from tests.test_auth import register
from tests.test_features import isolated, needs_ffmpeg, setup  # noqa: F401


def login(client, password, email="a@example.com"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_login_is_throttled_and_success_resets_counter(client):
    register(client)
    for _ in range(4):
        assert login(client, "sai").status_code == 401
    assert login(client, "mat-khau-123").status_code == 200
    for _ in range(5):
        assert login(client, "sai").status_code == 401
    assert login(client, "mat-khau-123").status_code == 429
    # Email không tồn tại cũng bị giới hạn như nhau
    for _ in range(5):
        login(client, "sai", "z@example.com")
    assert login(client, "sai", "z@example.com").status_code == 429


def test_change_password_signs_out_other_devices(client_factory):
    a, b = client_factory(), client_factory()
    headers = register(a)
    assert login(b, "mat-khau-123").status_code == 200
    body = {"current_password": "sai", "new_password": "mat-khau-moi-1"}
    assert a.post("/api/auth/password", json=body, headers=headers).status_code == 400
    body["current_password"] = "mat-khau-123"
    assert a.post("/api/auth/password", json=body, headers=headers).status_code == 200
    assert b.post("/api/auth/refresh").status_code == 401
    assert a.post("/api/auth/refresh").status_code == 200
    assert login(b, "mat-khau-123").status_code == 401
    assert login(b, "mat-khau-moi-1").status_code == 200


def test_member_management_protects_owner(client_factory):
    owner, admin = client_factory(), client_factory()
    headers, base, _ = setup(owner)
    new = {"email": "b@example.com", "role": "admin", "full_name": "B", "password": "mat-khau-123"}
    assert owner.post(f"{base}/members", json=new, headers=headers).status_code == 201
    assert owner.post(f"{base}/members", json=new, headers=headers).status_code == 409

    token = login(admin, "mat-khau-123", "b@example.com").json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {token}"}
    members = {
        m["email"]: m["user_id"] for m in owner.get(f"{base}/members", headers=headers).json()
    }
    boss, other = members["a@example.com"], members["b@example.com"]

    assert admin.delete(f"{base}/members/{boss}", headers=admin_headers).status_code == 403
    promote = {"role": "owner"}
    assert (
        admin.put(f"{base}/members/{other}", json=promote, headers=admin_headers).status_code == 403
    )
    demote = {"role": "viewer"}
    assert owner.put(f"{base}/members/{boss}", json=demote, headers=headers).status_code == 409
    assert owner.delete(f"{base}/members/{boss}", headers=headers).status_code == 409
    assert owner.delete(f"{base}/members/{other}", headers=headers).status_code == 204
    assert admin.get(f"{base}/members", headers=admin_headers).status_code == 404


@needs_ffmpeg
def test_banned_words_are_checked_when_editing_and_rendering(client):
    headers, base, _ = setup(client)
    client.post(f"{base}/content", json={"topic": "Chủ đề thử từ cấm"}, headers=headers)
    item = client.get(f"{base}/content", headers=headers).json()[0]
    kit = {"brand_name": "Shop", "banned_keywords": ["cam kết", "giả lập"]}
    client.put(f"{base}/brand-kit", json=kit, headers=headers)

    url = f"{base}/content/{item['id']}/scenes/0"
    bad = {"voiceover_text": "Shop Cam Kết rẻ nhất", "visual_prompt": "x"}
    assert client.put(url, json=bad, headers=headers).status_code == 422
    assert client.get(f"{base}/content", headers=headers).json()[0]["status"] == "waiting_approval"

    # Sửa cảnh 1 hợp lệ, nhưng cảnh 2 cũ chứa từ vừa bị cấm
    good = {"voiceover_text": "Áo mới về", "visual_prompt": "x"}
    assert client.put(url, json=good, headers=headers).status_code == 202
    after = client.get(f"{base}/content", headers=headers).json()[0]
    assert after["status"] == "failed" and "từ cấm" in after["error"]


def test_registration_can_be_closed(client, monkeypatch):
    monkeypatch.setattr(settings, "allow_registration", False)
    body = {
        "email": "la@example.com",
        "password": "mat-khau-dai",
        "full_name": "Lạ",
        "workspace_name": "X",
    }
    assert client.post("/api/auth/register", json=body).status_code == 403


def test_removed_member_stops_receiving_notifications(client, engine):
    headers, base, workspace_id = setup(client)
    member = {
        "email": "nv@example.com",
        "role": "editor",
        "full_name": "NV",
        "password": "mat-khau-tam",
    }
    assert client.post(f"{base}/members", json=member, headers=headers).status_code == 201
    members = client.get(f"{base}/members", headers=headers).json()
    user_id = next(m["user_id"] for m in members if m["email"] == member["email"])
    with Session(engine) as db:
        db.add(
            NotificationChannel(
                workspace_id=workspace_id, user_id=user_id, channel="telegram", address="123"
            )
        )
        db.commit()

    assert client.delete(f"{base}/members/{user_id}", headers=headers).status_code == 204
    with Session(engine) as db:
        assert db.scalars(select(NotificationChannel)).all() == []
