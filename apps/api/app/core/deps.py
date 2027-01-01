import uuid
from collections.abc import Callable

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import decode_access_token
from app.models import User, WorkspaceMember

bearer = HTTPBearer(auto_error=False)
ROLE_RANK = {"viewer": 0, "editor": 1, "admin": 2, "owner": 3}


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(401, "Chưa đăng nhập", headers={"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise unauthorized
    try:
        user_id, version = decode_access_token(credentials.credentials)
    except (jwt.InvalidTokenError, ValueError):
        raise unauthorized from None
    user = db.get(User, user_id)
    if user is None or not user.is_active or user.token_version != version:
        raise unauthorized
    db.commit()
    return user


def require_role(minimum: str) -> Callable[..., WorkspaceMember]:
    """Mọi API theo workspace phải đi qua đây."""

    def check(
        workspace_id: uuid.UUID,
        user: User = Depends(current_user),
        db: Session = Depends(get_db),
    ) -> WorkspaceMember:
        member = db.get(WorkspaceMember, (workspace_id, user.id))
        if member is None or member.invited:
            # 404 để không lộ workspace của người khác có tồn tại hay không
            raise HTTPException(404, "Không tìm thấy workspace")
        if ROLE_RANK[member.role] < ROLE_RANK[minimum]:
            raise HTTPException(403, "Không đủ quyền")
        # Trả kết nối về pool trong lúc request chờ tới lượt chạy
        db.commit()
        return member

    return check
