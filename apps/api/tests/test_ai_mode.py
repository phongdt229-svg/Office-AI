"""Mức dùng Gemini: giả lập, chỉ kịch bản, đầy đủ."""

from app.core.config import settings
from app.services.providers import (
    FreeProvider,
    GeminiProvider,
    ScriptOnlyProvider,
    Usage,
    get_provider,
)
from tests.test_features import isolated, setup  # noqa: F401


def test_cheap_modes_do_not_call_gemini_for_media(monkeypatch):
    monkeypatch.setattr(settings, "gemini_api_key", "khoa-gia")
    monkeypatch.setattr(settings, "ai_simulate", False)

    def blocked(*args):
        raise AssertionError("không được gọi Gemini")

    monkeypatch.setattr(GeminiProvider, "_post", blocked)

    assert type(get_provider("fake")) is FreeProvider
    assert type(get_provider("script")) is ScriptOnlyProvider
    assert type(get_provider("full")) is GeminiProvider
    for mode in ("fake", "script"):
        provider = get_provider(mode)
        assert provider.speech("m", "xin chào")[1] == Usage()
        assert provider.image("m", "cảnh")[1] == Usage()
    assert get_provider("fake").embed("m", "chữ")[1] == Usage()


def test_admin_changes_ai_mode(client, monkeypatch):
    headers, base, _ = setup(client)
    assert client.get(f"{base}/costs", headers=headers).json()["ai_mode"] == "full"

    assert client.put(f"{base}/ai-mode", json={"ai_mode": "x"}, headers=headers).status_code == 422
    res = client.put(f"{base}/ai-mode", json={"ai_mode": "fake"}, headers=headers)
    assert res.status_code == 204, res.text

    monkeypatch.setattr(settings, "gemini_api_key", "khoa-gia")
    monkeypatch.setattr(settings, "ai_simulate", False)
    costs = client.get(f"{base}/costs", headers=headers).json()
    assert costs["ai_mode"] == "fake"
    assert float(costs["estimate_per_video_usd"]) == 0
    assert costs["simulated"] is True
