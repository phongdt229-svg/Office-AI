import pytest
from sqlalchemy import text


def register(client, email="a@example.com"):
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "mat-khau-123",
            "full_name": "Người A",
            "workspace_name": "Shop A",
        },
    )
    assert res.status_code == 201, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_register_creates_owner_workspace(client):
    headers = register(client)
    body = client.get("/api/auth/me", headers=headers).json()
    assert [w["role"] for w in body["workspaces"]] == ["owner"]


def test_duplicate_email_ignores_case(client):
    register(client)
    res = client.post(
        "/api/auth/register",
        json={
            "email": "A@Example.com",
            "password": "mat-khau-123",
            "full_name": "B",
            "workspace_name": "B",
        },
    )
    assert res.status_code == 409


def test_wrong_password_and_unknown_email_look_the_same(client):
    register(client)
    wrong = client.post("/api/auth/login", json={"email": "a@example.com", "password": "sai"})
    unknown = client.post("/api/auth/login", json={"email": "z@example.com", "password": "sai"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()


def test_refresh_rotates_and_old_token_is_rejected(client):
    register(client)
    old = client.cookies["refresh_token"]
    assert client.post("/api/auth/refresh").status_code == 200
    assert client.cookies["refresh_token"] != old

    client.cookies.clear()
    client.cookies.set("refresh_token", old)
    assert client.post("/api/auth/refresh").status_code == 401


def test_logout_revokes_refresh_token(client):
    register(client)
    token = client.cookies["refresh_token"]
    assert client.post("/api/auth/logout").status_code == 204
    client.cookies.set("refresh_token", token)
    assert client.post("/api/auth/refresh").status_code == 401


def test_cannot_access_another_workspace(client_factory):
    a, b = client_factory(), client_factory()
    headers_a = register(a, "a@example.com")
    headers_b = register(b, "b@example.com")
    workspace_a = a.get("/api/auth/me", headers=headers_a).json()["workspaces"][0]["id"]

    url = f"/api/workspaces/{workspace_a}/members"
    assert a.get(url, headers=headers_a).status_code == 200
    assert b.get(url, headers=headers_b).status_code == 404
    assert client_factory().get(url).status_code == 401


def test_viewer_cannot_list_members(client, engine):
    headers = register(client)
    workspace = client.get("/api/auth/me", headers=headers).json()["workspaces"][0]["id"]
    with engine.begin() as conn:
        conn.execute(text("UPDATE workspace_members SET role = 'viewer'"))
    assert client.get(f"/api/workspaces/{workspace}/members", headers=headers).status_code == 403


@pytest.mark.parametrize(
    "field, value",
    [
        ("email", "khong-phai-email"),
        ("password", "ngan"),
        ("full_name", ""),
        ("workspace_name", ""),
    ],
)
def test_register_rejects_invalid_input(client, field, value):
    body = {
        "email": "a@example.com",
        "password": "mat-khau-123",
        "full_name": "A",
        "workspace_name": "A",
    }
    body[field] = value
    assert client.post("/api/auth/register", json=body).status_code == 422


def test_disabled_user_loses_access(client, engine):
    headers = register(client)
    with engine.begin() as conn:
        conn.execute(text("UPDATE users SET is_active = FALSE"))
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert client.post("/api/auth/refresh").status_code == 401
    login = {"email": "a@example.com", "password": "mat-khau-123"}
    assert client.post("/api/auth/login", json=login).status_code == 401


def test_expired_refresh_token_is_rejected(client, engine):
    register(client)
    with engine.begin() as conn:
        conn.execute(text("UPDATE refresh_tokens SET expires_at = NOW() - INTERVAL '1 second'"))
    assert client.post("/api/auth/refresh").status_code == 401


def test_refresh_cookie_is_http_only(client):
    res = client.post(
        "/api/auth/register",
        json={
            "email": "a@example.com",
            "password": "mat-khau-123",
            "full_name": "A",
            "workspace_name": "A",
        },
    )
    cookie = res.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert "path=/api/auth" in cookie
