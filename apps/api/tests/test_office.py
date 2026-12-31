"""Phân vai theo bước, chuyển giao việc và luồng trạng thái văn phòng."""

import json

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Agent, RunStep, UsageLog
from app.routers import office
from tests.test_features import add_agent, isolated, needs_ffmpeg, setup  # noqa: F401


def stream(client, base, headers, monkeypatch):
    monkeypatch.setattr(office, "STREAM_SECONDS", 0)
    res = client.get(f"{base}/office/stream", headers=headers)
    assert res.headers["content-type"].startswith("text/event-stream")
    return json.loads(res.text.removeprefix("data: "))


@needs_ffmpeg
def test_roles_split_the_work(client, engine, monkeypatch):
    headers, base, workspace_id = setup(client)
    body, writer = add_agent(client, headers, base)
    ids = {"writer": writer}
    for role in ("media", "editor"):
        data = {**body, "name": role, "pipeline_role": role}
        ids[role] = client.post(f"{base}/agents", json=data, headers=headers).json()["id"]

    created = client.post(f"{base}/content", json={"topic": "Áo thun mùa hè"}, headers=headers)
    assert created.json()["status"] == "waiting_approval", created.json()

    with Session(engine) as db:
        steps = db.scalars(select(RunStep).order_by(RunStep.started_at)).all()
        assert [(s.step_type, str(s.agent_id)) for s in steps] == [
            ("dedupe", ids["writer"]),
            ("script", ids["writer"]),
            ("media", ids["media"]),
            ("render", ids["editor"]),
        ]
        paid_by = {str(u.agent_id) for u in db.scalars(select(UsageLog))}
        assert paid_by == {ids["writer"], ids["media"]}  # dựng video không tốn tiền AI

    state = stream(client, base, headers, monkeypatch)
    assert [(h["from"], h["to"]) for h in state["handoffs"]] == [
        (ids["writer"], ids["media"]),
        (ids["media"], ids["editor"]),
    ]
    status = {a["id"]: a["status"] for a in state["agents"]}
    assert status == {
        ids["writer"]: "idle",
        ids["media"]: "idle",
        ids["editor"]: "waiting_approval",
    }

    client.post(
        f"{base}/content/{created.json()['id']}/decision", json={"approve": True}, headers=headers
    )
    with Session(engine) as db:
        assert {a.status for a in db.scalars(select(Agent))} == {"idle"}


def test_stream_only_shows_own_workspace(client_factory, monkeypatch):
    a, b = client_factory(), client_factory()
    headers_a, base_a, _ = setup(a)
    headers_b, base_b, _ = setup(b, "b@example.com")
    add_agent(a, headers_a, base_a)
    assert stream(b, base_b, headers_b, monkeypatch) == {"agents": [], "handoffs": []}
    assert b.get(f"{base_a}/office/stream", headers=headers_b).status_code in (403, 404)
    assert a.get(f"{base_a}/office/stream").status_code == 401


def test_manager_dispatches_before_writing(client, engine):
    headers, base, _ = setup(client)
    body, writer = add_agent(client, headers, base)
    data = {**body, "name": "Sếp", "pipeline_role": "manager"}
    manager = client.post(f"{base}/agents", json=data, headers=headers).json()["id"]

    client.post(f"{base}/content", json={"topic": "Áo thun mùa hè"}, headers=headers)

    # Chỉ xét phần đầu dây chuyền nên không cần FFmpeg
    with Session(engine) as db:
        steps = db.scalars(select(RunStep).order_by(RunStep.started_at)).all()
        assert [(s.step_type, str(s.agent_id)) for s in steps][:3] == [
            ("plan", manager),
            ("dedupe", writer),
            ("script", writer),
        ]
