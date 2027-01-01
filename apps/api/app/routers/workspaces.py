import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import current_user, require_role
from app.core.security import password_hasher
from app.models import User, WorkspaceMember
from app.schemas import MemberIn, MemberOut, RoleIn
from app.services import audit

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


@router.get("/{workspace_id}/members", response_model=list[MemberOut])
def list_members(
    member: WorkspaceMember = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(User, WorkspaceMember.role, WorkspaceMember.invited)
        .join(WorkspaceMember, WorkspaceMember.user_id == User.id)
        .where(WorkspaceMember.workspace_id == member.workspace_id)
    )
    # Người chưa đồng ý thì không lộ họ tên cho bên mời
    return [
        MemberOut(
            user_id=u.id,
            email=u.email,
            full_name="" if invited else u.full_name,
            role=role,
            invited=invited,
        )
        for u, role, invited in rows
    ]


def invitation(db: Session, workspace_id: uuid.UUID, user: User) -> WorkspaceMember:
    member = db.get(WorkspaceMember, (workspace_id, user.id), with_for_update=True)
    if member is None or not member.invited:
        raise HTTPException(404, "Không tìm thấy lời mời")
    return member


@router.post("/{workspace_id}/invitation", status_code=204)
def accept_invitation(
    workspace_id: uuid.UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    member = invitation(db, workspace_id, user)
    member.invited = False
    audit.record(db, member, "accept_invitation", user.id, role=member.role)
    db.commit()


@router.delete("/{workspace_id}/invitation", status_code=204)
def decline_invitation(
    workspace_id: uuid.UUID,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    member = invitation(db, workspace_id, user)
    audit.record(db, member, "decline_invitation", user.id)
    db.delete(member)
    db.commit()


def guard_owner(actor: WorkspaceMember, *roles: str) -> None:
    """Chỉ owner được trao hoặc thu quyền owner."""
    if "owner" in roles and actor.role != "owner":
        raise HTTPException(403, "Chỉ owner được thay đổi quyền owner")


def find_member(db: Session, workspace_id: uuid.UUID, user_id: uuid.UUID) -> WorkspaceMember:
    # Khoá các owner để hai request không cùng gỡ hai owner cuối
    db.execute(
        select(WorkspaceMember.user_id)
        .where(WorkspaceMember.workspace_id == workspace_id, WorkspaceMember.role == "owner")
        .with_for_update()
    )
    member = db.get(WorkspaceMember, (workspace_id, user_id))
    if member is None:
        raise HTTPException(404, "Không tìm thấy thành viên")
    return member


def ensure_other_owner(db: Session, member: WorkspaceMember) -> None:
    if member.role != "owner" or member.invited:
        return
    owners = db.scalar(
        select(func.count())
        .select_from(WorkspaceMember)
        .where(
            WorkspaceMember.workspace_id == member.workspace_id,
            WorkspaceMember.role == "owner",
            WorkspaceMember.invited.is_(False),
        )
    )
    if owners <= 1:
        raise HTTPException(409, "Workspace phải còn ít nhất một owner")


@router.post("/{workspace_id}/members", status_code=201)
def add_member(
    data: MemberIn,
    actor: WorkspaceMember = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    guard_owner(actor, data.role)
    email = data.email.lower()
    user = db.scalar(select(User).where(User.email == email))
    # Tài khoản có sẵn phải tự đồng ý; tài khoản do quản trị viên tạo thì vào thẳng
    invited = user is not None
    if user is None:
        if not (data.full_name and data.password):
            raise HTTPException(422, "Email mới cần thêm họ tên và mật khẩu tạm")
        user = User(
            email=email,
            full_name=data.full_name,
            password_hash=password_hasher.hash(data.password),
        )
        db.add(user)
        db.flush()
    elif db.get(WorkspaceMember, (actor.workspace_id, user.id)):
        raise HTTPException(409, "Người này đã là thành viên")
    db.add(
        WorkspaceMember(
            workspace_id=actor.workspace_id, user_id=user.id, role=data.role, invited=invited
        )
    )
    audit.record(db, actor, "add_member", user.id, role=data.role)
    db.commit()


@router.put("/{workspace_id}/members/{user_id}", status_code=204)
def change_role(
    user_id: uuid.UUID,
    data: RoleIn,
    actor: WorkspaceMember = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    member = find_member(db, actor.workspace_id, user_id)
    guard_owner(actor, member.role, data.role)
    if data.role != "owner":
        ensure_other_owner(db, member)
    member.role = data.role
    audit.record(db, actor, "change_role", user_id, role=data.role)
    db.commit()


@router.delete("/{workspace_id}/members/{user_id}", status_code=204)
def remove_member(
    user_id: uuid.UUID,
    actor: WorkspaceMember = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    member = find_member(db, actor.workspace_id, user_id)
    guard_owner(actor, member.role)
    ensure_other_owner(db, member)
    audit.record(db, actor, "remove_member", user_id)
    db.delete(member)
    db.commit()
