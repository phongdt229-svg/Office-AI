"""Logo, nhạc nền, video quay thật, cảnh báo ngân sách, gợi ý model."""

from decimal import Decimal

from app.services import ai, media, notifications
from app.services.providers import FakeProvider, Usage
from tests.test_features import add_agent, isolated, needs_ffmpeg, setup  # noqa: F401


def make(tmp_path, name, *args):
    path = tmp_path / name
    media.run_ffmpeg([*args, str(path)], tmp_path)
    return path


@needs_ffmpeg
def test_real_footage_logo_and_music(tmp_path):
    footage = make(tmp_path, "clip.mp4", "-f", "lavfi", "-i", "testsrc=size=320x240:d=1")
    music = make(tmp_path, "music.mp3", "-f", "lavfi", "-i", "sine=d=1")
    logo = make(tmp_path, "logo.png", "-f", "lavfi", "-i", "color=red:s=50x50", "-frames:v", "1")
    voice = tmp_path / "voice.wav"
    voice.write_bytes(FakeProvider().speech("m", "x" * 60)[0])

    scene, final = tmp_path / "scene.mp4", tmp_path / "final.mp4"
    media.render_scene(footage, voice, "Lời thoại", scene, logo)
    media.add_music(scene, music, final)
    assert final.read_bytes()[4:8] == b"ftyp"


def test_brand_uploads_check_type(client):
    headers, base, _ = setup(client)
    url = f"{base}/brand-kit/logo"
    png = {"file": ("a.png", b"\x89PNG\r\n\x1a\n", "image/png")}
    assert client.post(url, files=png, headers=headers).status_code == 409
    client.put(f"{base}/brand-kit", json={"brand_name": "S"}, headers=headers)
    assert client.post(url, files=png, headers=headers).json()["logo_url"]
    mp3 = {"file": ("a.mp3", b"ID3", "audio/mpeg")}
    assert client.post(url, files=mp3, headers=headers).status_code == 415
    assert client.post(f"{base}/brand-kit/music", files=mp3, headers=headers).status_code == 200
    bad = {"brand_name": "S", "color_palette": ["red"]}
    assert client.put(f"{base}/brand-kit", json=bad, headers=headers).status_code == 422


def test_warns_once_when_crossing_eighty_percent(client, engine, monkeypatch):
    from sqlalchemy.orm import sessionmaker

    headers, base, workspace = setup(client)
    client.put(
        f"{base}/budget", json={"daily_limit_usd": 1, "monthly_limit_usd": 100}, headers=headers
    )
    messages = []
    monkeypatch.setattr(notifications, "notify", lambda db, ws, text, *a: messages.append(text))
    usage = Usage(output=120_000)  # 0.30 USD mỗi lần
    with sessionmaker(engine, expire_on_commit=False)() as db:
        for _ in range(3):
            ai.call(db, workspace, "gemini-3.5-flash-lite", usage, lambda p, m: (None, usage))
        assert ai.spent_since(db, workspace, ai.period_starts()[0]) == Decimal("0.9")
    assert len(messages) == 1 and "ngày" in messages[0]


def test_tip_for_expensive_model_on_simple_work(client):
    headers, base, _ = setup(client)
    body, agent_id = add_agent(client, headers, base)
    assert client.get(f"{base}/costs", headers=headers).json()["tips"] == []
    body = {**body, "model_name": "gemini-3.8-flash", "role_title": "Viết hashtag"}
    client.put(f"{base}/agents/{agent_id}", json=body, headers=headers)
    assert "Lan" in client.get(f"{base}/costs", headers=headers).json()["tips"][0]
