"""Các lỗi tìm được khi pentest, giữ lại để không tái diễn."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import text

from app.core.config import settings
from app.routers import auth, office
from tests.test_auth import register
from tests.test_features import setup

PASSWORD = "mat-khau-123"


def login(client, password, email="a@example.com"):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_stranger_cannot_lock_out_a_known_browser(client_factory):
    owner, attacker = client_factory(), client_factory()
    register(owner)
    for _ in range(5):
        assert login(attacker, "doan-sai").status_code == 401
    assert login(attacker, "doan-sai").status_code == 429
    assert login(owner, PASSWORD).status_code == 200


def test_device_cookie_of_one_email_does_not_help_guess_another(client_factory):
    victim, attacker = client_factory(), client_factory()
    register(victim)
    register(attacker, "kedoan@example.com")
    for _ in range(5):
        assert login(attacker, "doan-sai").status_code == 401
    assert login(attacker, "doan-sai").status_code == 429


def test_spraying_many_emails_is_capped(client, monkeypatch):
    monkeypatch.setattr(auth, "GLOBAL_ATTEMPTS", 8)
    codes = [login(client, "sai", f"u{i}@example.com").status_code for i in range(10)]
    assert codes == [401] * 8 + [429] * 2


def test_successful_logins_do_not_use_up_the_shared_limit(client_factory, monkeypatch):
    monkeypatch.setattr(auth, "GLOBAL_ATTEMPTS", 2)
    register(client_factory())
    for _ in range(4):
        assert login(client_factory(), PASSWORD).status_code == 200


def test_ip_limit_when_a_trusted_proxy_is_configured(client, monkeypatch):
    monkeypatch.setattr(settings, "trust_proxy_ip", True)
    monkeypatch.setattr(auth, "IP_ATTEMPTS", 6)
    codes = [login(client, "sai", f"u{i}@example.com").status_code for i in range(8)]
    assert codes == [401] * 6 + [429] * 2


def test_registration_is_rate_limited(client_factory, monkeypatch):
    monkeypatch.setattr(settings, "register_hourly_limit", 3)
    for i in range(3):
        register(client_factory(), f"u{i}@example.com")
    body = {"email": "u9@example.com", "password": PASSWORD, "full_name": "B"}
    res = client_factory().post("/api/auth/register", json=body | {"workspace_name": "B"})
    assert res.status_code == 429


def test_reusing_a_rotated_token_signs_out_everywhere(client, engine):
    headers = register(client)
    stolen = client.cookies["refresh_token"]
    fresh = client.post("/api/auth/refresh").json()["access_token"]
    current = client.cookies["refresh_token"]
    with engine.begin() as conn:
        conn.execute(text("UPDATE refresh_tokens SET rotated_at = NOW() - INTERVAL '1 minute'"))

    client.cookies.set("refresh_token", stolen, path="/api/auth")
    assert client.post("/api/auth/refresh").status_code == 401
    client.cookies.set("refresh_token", current, path="/api/auth")
    assert client.post("/api/auth/refresh").status_code == 401
    for old in (headers, {"Authorization": f"Bearer {fresh}"}):
        assert client.get("/api/auth/me", headers=old).status_code == 401


def test_password_change_kills_old_access_tokens(client):
    headers = register(client)
    body = {"current_password": PASSWORD, "new_password": "mat-khau-moi-1"}
    new = client.post("/api/auth/password", json=body, headers=headers).json()["access_token"]
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {new}"}).status_code == 200


def test_device_token_is_not_an_access_token(client):
    register(client)
    headers = {"Authorization": f"Bearer {client.cookies['device']}"}
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_existing_account_must_accept_the_invitation(client_factory):
    owner, guest = client_factory(), client_factory()
    headers, base, _ = setup(owner)
    theirs = register(guest, "khach@example.com")
    add = {"email": "khach@example.com", "role": "owner"}
    assert owner.post(f"{base}/members", json=add, headers=headers).status_code == 201

    # Chưa đồng ý: không có quyền, không lộ họ tên, không được tính là owner
    assert guest.get(f"{base}/members", headers=theirs).status_code == 404
    me = guest.get("/api/auth/me", headers=theirs).json()
    assert len(me["workspaces"]) == 1 and len(me["invitations"]) == 1
    members = owner.get(f"{base}/members", headers=headers).json()
    invited = next(m for m in members if m["invited"])
    assert invited["full_name"] == ""
    boss = next(m["user_id"] for m in members if not m["invited"])
    assert owner.delete(f"{base}/members/{boss}", headers=headers).status_code == 409

    url = f"{base}/invitation"
    assert owner.post(url, headers=headers).status_code == 404
    assert guest.post(url, headers=theirs).status_code == 204
    assert guest.get(f"{base}/members", headers=theirs).status_code == 200


def test_invitation_can_be_declined(client_factory):
    owner, guest = client_factory(), client_factory()
    headers, base, _ = setup(owner)
    theirs = register(guest, "khach@example.com")
    add = {"email": "khach@example.com", "role": "viewer"}
    owner.post(f"{base}/members", json=add, headers=headers)
    assert guest.delete(f"{base}/invitation", headers=theirs).status_code == 204
    assert guest.get("/api/auth/me", headers=theirs).json()["invitations"] == []
    assert len(owner.get(f"{base}/members", headers=headers).json()) == 1


def test_oversized_bodies_are_rejected(client):
    headers, base, _ = setup(client)
    big = {"topic": "x" * (2 * 1024 * 1024)}
    assert client.post(f"{base}/content", json=big, headers=headers).status_code == 413
    chunked = client.post("/api/auth/login", content=iter([b"{}"]))
    assert chunked.status_code == 411


def test_bad_values_are_422_instead_of_500(client):
    headers, base, _ = setup(client)
    nul = {"name": "a\x00b"}
    assert client.post(f"{base}/products", json=nul, headers=headers).status_code == 422
    for schedule in (
        {"cron_expression": "0 0 31 2 *"},
        {"cron_expression": "0 8 * * *", "timezone": "A" * 5000},
    ):
        res = client.post(f"{base}/schedules", json=schedule, headers=headers)
        assert res.status_code == 422, res.text


def test_streams_per_user_are_capped(client):
    headers, base, _ = setup(client)
    user_id = client.get("/api/auth/me", headers=headers).json()["id"]
    later = datetime.now(UTC).timestamp() * 10  # luôn lớn hơn time.monotonic()
    office.open_streams[uuid.UUID(user_id)] = {i: later for i in range(office.MAX_STREAMS)}
    try:
        assert client.get(f"{base}/office/stream", headers=headers).status_code == 429
    finally:
        office.open_streams.clear()


def test_api_docs_are_off_by_default(client):
    assert client.get("/api/docs").status_code == 404
    assert client.get("/api/openapi.json").status_code == 404
