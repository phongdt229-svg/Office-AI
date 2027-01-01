import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=150)
    workspace_name: str = Field(min_length=1, max_length=150)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class PasswordIn(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class MemberIn(BaseModel):
    email: EmailStr
    role: Literal["owner", "admin", "editor", "viewer"]
    # Chỉ cần khi email chưa có tài khoản
    full_name: str | None = Field(None, max_length=150)
    password: str | None = Field(None, min_length=8, max_length=128)


class RoleIn(BaseModel):
    role: Literal["owner", "admin", "editor", "viewer"]


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: str
    full_name: str


class WorkspaceOut(BaseModel):
    id: uuid.UUID
    name: str
    role: str


class MeOut(UserOut):
    workspaces: list[WorkspaceOut]
    invitations: list[WorkspaceOut]


class MemberOut(BaseModel):
    user_id: uuid.UUID
    email: str
    full_name: str
    role: str
    invited: bool
