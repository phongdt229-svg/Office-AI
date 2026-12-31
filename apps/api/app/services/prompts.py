import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Agent, PromptVersion


def save_version(db: Session, agent: Agent, user_id: uuid.UUID, note: str | None = None) -> None:
    """Ghi một phiên bản nếu prompt khác bản gần nhất."""
    db.flush()
    # Khoá agent để hai người lưu cùng lúc không trùng số phiên bản
    db.execute(select(Agent.id).where(Agent.id == agent.id).with_for_update())
    latest = db.scalar(
        select(PromptVersion)
        .where(PromptVersion.agent_id == agent.id)
        .order_by(PromptVersion.version_number.desc())
        .limit(1)
    )
    if latest and latest.system_prompt == agent.system_prompt:
        return
    db.add(
        PromptVersion(
            agent_id=agent.id,
            version_number=(latest.version_number if latest else 0) + 1,
            system_prompt=agent.system_prompt,
            change_note=note,
            created_by=user_id,
        )
    )
