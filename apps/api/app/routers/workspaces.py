from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_role
from app.models import User, WorkspaceMember
from app.schemas import MemberOut

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


@router.get("/{workspace_id}/members", response_model=list[MemberOut])
def list_members(
    member: WorkspaceMember = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(User, WorkspaceMember.role)
        .join(WorkspaceMember, WorkspaceMember.user_id == User.id)
        .where(WorkspaceMember.workspace_id == member.workspace_id)
    )
    return [
        MemberOut(user_id=u.id, email=u.email, full_name=u.full_name, role=role) for u, role in rows
    ]
