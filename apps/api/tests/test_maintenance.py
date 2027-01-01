"""Chế độ bảo trì."""

from app.core.config import settings


def test_maintenance_blocks_api_but_keeps_health(client, monkeypatch):
    assert client.get("/api/health").json() == {"status": "ok"}
    monkeypatch.setattr(settings, "maintenance_mode", True)
    monkeypatch.setattr(settings, "maintenance_message", "Đang nâng cấp")

    health = client.get("/api/health").json()
    assert health["maintenance"] is True and health["message"] == "Đang nâng cấp"
    for res in (
        client.get("/api/auth/me"),
        client.post("/api/auth/login", json={"email": "a@example.com", "password": "x" * 10}),
        client.get("/api/docs"),
    ):
        assert res.status_code == 503 and res.json()["detail"] == "Đang nâng cấp"

    monkeypatch.setattr(settings, "maintenance_mode", False)
    assert client.get("/api/auth/me").status_code == 401
