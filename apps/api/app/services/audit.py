from sqlalchemy.orm import Session

from app.models import AuditLog, WorkspaceMember


def record(db: Session, member: WorkspaceMember, action: str, target: object = "", **meta) -> None:
    """Thêm vào session hiện tại, caller commit cùng thay đổi."""
    db.add(
        AuditLog(
            workspace_id=member.workspace_id,
            user_id=member.user_id,
            action=action,
            target_entity=str(target)[:100],
            meta=meta,
        )
    )
