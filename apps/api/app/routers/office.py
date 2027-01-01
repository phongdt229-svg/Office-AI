"""Văn phòng theo thời gian thực: đẩy trạng thái nhân viên và chuyển giao việc qua SSE."""

import asyncio
import json
import time
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import db as database
from app.core.db import get_db
from app.core.deps import require_role
from app.models import Agent, Department, RunStep, Workflow, WorkflowRun, WorkspaceMember

router = APIRouter(prefix="/workspaces/{workspace_id}/office", tags=["office"])
# Đóng kết nối định kỳ để kiểm tra lại quyền; trình duyệt tự nối lại
STREAM_SECONDS = 60
POLL_SECONDS = 1
HANDOFF_WINDOW = timedelta(seconds=30)
MAX_STREAMS = 10
# Người dùng -> {mã luồng: lúc hết hạn}. Đếm trong từng tiến trình API
open_streams: dict[uuid.UUID, dict[object, float]] = {}


def take_slot(user_id: uuid.UUID) -> object:
    now = time.monotonic()
    slots = open_streams.setdefault(user_id, {})
    for key in [k for k, expires in slots.items() if expires < now]:
        del slots[key]
    if len(slots) >= MAX_STREAMS:
        raise HTTPException(429, "Đang mở quá nhiều cửa sổ văn phòng, hãy đóng bớt")
    slot = object()
    slots[slot] = now + STREAM_SECONDS + 5
    return slot


def handoffs(db: Session, workspace_id: uuid.UUID) -> list[dict]:
    """Các lần việc chuyển từ người này sang người khác trong vài chục giây gần đây."""
    since = datetime.now(UTC) - HANDOFF_WINDOW
    recent = (
        select(RunStep.run_id)
        .join(WorkflowRun, WorkflowRun.id == RunStep.run_id)
        .join(Workflow, Workflow.id == WorkflowRun.workflow_id)
        .where(Workflow.workspace_id == workspace_id, RunStep.started_at >= since)
    )
    steps = db.scalars(
        select(RunStep).where(RunStep.run_id.in_(recent)).order_by(RunStep.started_at)
    )
    last: dict[uuid.UUID, uuid.UUID] = {}
    found = []
    for step in steps:
        previous = last.get(step.run_id)
        if step.agent_id:
            if previous and previous != step.agent_id and step.started_at >= since:
                found.append({"id": str(step.id), "from": str(previous), "to": str(step.agent_id)})
            last[step.run_id] = step.agent_id
    return found


def snapshot(workspace_id: uuid.UUID) -> str:
    with database.SessionLocal() as db:
        agents = db.scalars(
            select(Agent)
            .join(Department)
            .where(Department.workspace_id == workspace_id)
            .order_by(Agent.created_at)
        )
        return json.dumps(
            {
                "agents": [
                    {
                        "id": str(a.id),
                        "department_id": str(a.department_id),
                        "name": a.name,
                        "role_title": a.role_title,
                        "pipeline_role": a.pipeline_role,
                        "status": a.status,
                        "current_action": a.current_action,
                    }
                    for a in agents
                ],
                "handoffs": handoffs(db, workspace_id),
            }
        )


@router.get("/stream")
async def stream(
    m: WorkspaceMember = Depends(require_role("viewer")), db: Session = Depends(get_db)
):
    workspace_id, user_id = m.workspace_id, m.user_id
    slot = take_slot(user_id)
    db.close()  # không giữ kết nối database suốt thời gian stream

    async def events():
        loop = asyncio.get_running_loop()
        end = loop.time() + STREAM_SECONDS
        sent, quiet = None, 0
        try:
            while True:
                data = await run_in_threadpool(snapshot, workspace_id)
                if data != sent:
                    sent, quiet = data, 0
                    yield f"data: {data}\n\n"
                elif (quiet := quiet + 1) >= 10:
                    quiet = 0
                    yield ": giữ kết nối\n\n"
                if loop.time() >= end:
                    return
                await asyncio.sleep(POLL_SECONDS)
        finally:
            open_streams.get(user_id, {}).pop(slot, None)

    # no-transform: proxy của Next không nén, nếu nén thì sự kiện bị giữ lại
    headers = {"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"}
    return StreamingResponse(events(), media_type="text/event-stream", headers=headers)
