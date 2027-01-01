"""Phòng ban, agent, brand kit, sản phẩm, media."""

import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_role
from app.models import Agent, BrandKit, Department, ModelPricing, Product, WorkspaceMember
from app.services import audit, prompts, storage

router = APIRouter(prefix="/workspaces/{workspace_id}", tags=["catalog"])
MAX_UPLOAD = 50 * 1024 * 1024
MEDIA_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "video/mp4": ".mp4",
    "audio/mpeg": ".mp3",
}


def matches_content(suffix: str, data: bytes) -> bool:
    """File đi thẳng vào FFmpeg nên phần đầu phải đúng định dạng đã khai."""
    match suffix:
        case ".jpg":
            return data.startswith(b"\xff\xd8\xff")
        case ".png":
            return data.startswith(b"\x89PNG\r\n\x1a\n")
        case ".webp":
            return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
        case ".mp4":
            return data[4:8] == b"ftyp"
        case ".mp3":  # thẻ ID3 hoặc khung MPEG
            return data.startswith(b"ID3") or (data[:1] == b"\xff" and data[1:2] >= b"\xe0")
    return False


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class DepartmentIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: str | None = None
    color_theme: str = Field("#3B82F6", pattern=r"^#[0-9A-Fa-f]{6}$")


class DepartmentOut(Out, DepartmentIn):
    id: uuid.UUID


class AgentIn(BaseModel):
    department_id: uuid.UUID
    name: str = Field(min_length=1, max_length=100)
    role_title: str = Field(min_length=1, max_length=100)
    system_prompt: str = Field(min_length=1, max_length=20000)
    model_name: str
    temperature: Decimal = Field(Decimal("0.7"), ge=0, le=2)
    pipeline_role: Literal["manager", "writer", "media", "editor"] | None = None

    @field_validator("pipeline_role", mode="before")
    @classmethod
    def empty_is_none(cls, value):
        return value or None


class AgentOut(Out, AgentIn):
    id: uuid.UUID
    status: str
    current_action: str


class BrandKitIn(BaseModel):
    brand_name: str = Field(min_length=1, max_length=150)
    tone_of_voice: str | None = Field(None, max_length=5000)
    color_palette: list[Annotated[str, Field(pattern=r"^#[0-9A-Fa-f]{6}$")]] = Field(
        [], max_length=8
    )
    banned_keywords: list[str] = []
    pronunciation_dict: dict[str, str] = {}


class BrandKitOut(Out, BrandKitIn):
    logo_url: str | None
    music_url: str | None


class ProductIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    price: Decimal | None = Field(None, ge=0, lt=10**10)
    usp: str | None = None
    promotion_info: str | None = None
    purchase_url: HttpUrl | None = None
    is_active: bool = True


class ProductOut(Out):
    id: uuid.UUID
    name: str
    price: Decimal | None
    usp: str | None
    promotion_info: str | None
    purchase_url: str | None
    is_active: bool
    media_assets: list[str]
    created_at: datetime


def owned[T](db: Session, model: type[T], item_id: uuid.UUID, workspace_id: uuid.UUID) -> T:
    """Lấy bản ghi, chỉ khi thuộc đúng workspace."""
    query = select(model).where(model.id == item_id)
    if model is Agent:
        query = query.join(Department).where(Department.workspace_id == workspace_id)
    else:
        query = query.where(model.workspace_id == workspace_id)
    item = db.scalar(query)
    if item is None:
        raise HTTPException(404, "Không tìm thấy")
    return item


def save(db: Session, member: WorkspaceMember, item, action: str):
    db.add(item)
    db.flush()
    audit.record(db, member, action, item.id)
    db.commit()
    db.refresh(item)
    return item


def remove(db: Session, member: WorkspaceMember, item, action: str) -> None:
    audit.record(db, member, action, item.id)
    db.delete(item)
    db.commit()


viewer, editor, admin = require_role("viewer"), require_role("editor"), require_role("admin")


@router.get("/departments", response_model=list[DepartmentOut])
def list_departments(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    return db.scalars(
        select(Department)
        .where(Department.workspace_id == m.workspace_id)
        .order_by(Department.created_at)
    ).all()


@router.post("/departments", response_model=DepartmentOut, status_code=201)
def create_department(
    data: DepartmentIn, m: WorkspaceMember = Depends(admin), db: Session = Depends(get_db)
):
    item = Department(**data.model_dump(), workspace_id=m.workspace_id, created_by=m.user_id)
    return save(db, m, item, "create_department")


@router.put("/departments/{item_id}", response_model=DepartmentOut)
def update_department(
    item_id: uuid.UUID,
    data: DepartmentIn,
    m: WorkspaceMember = Depends(admin),
    db: Session = Depends(get_db),
):
    item = owned(db, Department, item_id, m.workspace_id)
    for key, value in data.model_dump().items():
        setattr(item, key, value)
    return save(db, m, item, "update_department")


@router.delete("/departments/{item_id}", status_code=204)
def delete_department(
    item_id: uuid.UUID, m: WorkspaceMember = Depends(admin), db: Session = Depends(get_db)
):
    remove(db, m, owned(db, Department, item_id, m.workspace_id), "delete_department")


@router.get("/models", response_model=list[str])
def list_models(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    """Model dùng được cho agent (tác vụ văn bản)."""
    names = db.scalars(select(ModelPricing.model_name).order_by(ModelPricing.model_name))
    return [n for n in names if not any(k in n for k in ("tts", "banana", "embedding"))]


@router.get("/agents", response_model=list[AgentOut])
def list_agents(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    return db.scalars(
        select(Agent)
        .join(Department)
        .where(Department.workspace_id == m.workspace_id)
        .order_by(Agent.created_at)
    ).all()


def apply_agent(db: Session, m: WorkspaceMember, agent: Agent, data: AgentIn) -> None:
    owned(db, Department, data.department_id, m.workspace_id)
    if data.model_name not in list_models(m, db):
        raise HTTPException(422, "Model không được hỗ trợ")
    for key, value in data.model_dump().items():
        setattr(agent, key, value)
    db.add(agent)
    prompts.save_version(db, agent, m.user_id)


@router.post("/agents", response_model=AgentOut, status_code=201)
def create_agent(data: AgentIn, m: WorkspaceMember = Depends(admin), db: Session = Depends(get_db)):
    agent = Agent()
    apply_agent(db, m, agent, data)
    return save(db, m, agent, "create_agent")


@router.put("/agents/{item_id}", response_model=AgentOut)
def update_agent(
    item_id: uuid.UUID,
    data: AgentIn,
    m: WorkspaceMember = Depends(admin),
    db: Session = Depends(get_db),
):
    agent = owned(db, Agent, item_id, m.workspace_id)
    apply_agent(db, m, agent, data)
    return save(db, m, agent, "update_agent")


@router.delete("/agents/{item_id}", status_code=204)
def delete_agent(
    item_id: uuid.UUID, m: WorkspaceMember = Depends(admin), db: Session = Depends(get_db)
):
    remove(db, m, owned(db, Agent, item_id, m.workspace_id), "delete_agent")


def find_brand_kit(db: Session, workspace_id: uuid.UUID) -> BrandKit | None:
    return db.scalar(select(BrandKit).where(BrandKit.workspace_id == workspace_id))


@router.get("/brand-kit", response_model=BrandKitOut | None)
def get_brand_kit(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    return find_brand_kit(db, m.workspace_id)


@router.put("/brand-kit", response_model=BrandKitOut)
def put_brand_kit(
    data: BrandKitIn, m: WorkspaceMember = Depends(editor), db: Session = Depends(get_db)
):
    kit = find_brand_kit(db, m.workspace_id) or BrandKit(workspace_id=m.workspace_id)
    for key, value in data.model_dump().items():
        setattr(kit, key, value)
    return save(db, m, kit, "update_brand_kit")


def read_upload(file: UploadFile, allowed: dict[str, str]) -> tuple[str, bytes]:
    suffix = allowed.get(file.content_type or "")
    if suffix is None:
        raise HTTPException(415, "Định dạng file không được hỗ trợ")
    data = file.file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "File lớn hơn 50MB")
    if not matches_content(suffix, data):
        raise HTTPException(415, "Nội dung file không đúng định dạng")
    return suffix, data


@router.post("/brand-kit/{kind}", response_model=BrandKitOut)
def upload_brand_file(
    kind: Literal["logo", "music"],
    file: UploadFile,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    kit = find_brand_kit(db, m.workspace_id)
    if kit is None:
        raise HTTPException(409, "Hãy lưu tên thương hiệu trước")
    prefix = "image/" if kind == "logo" else "audio/"
    allowed = {k: v for k, v in MEDIA_TYPES.items() if k.startswith(prefix)}
    suffix, data = read_upload(file, allowed)
    setattr(kit, f"{kind}_url", storage.save(m.workspace_id, "brand", suffix, data))
    return save(db, m, kit, f"upload_{kind}")


@router.get("/products", response_model=list[ProductOut])
def list_products(m: WorkspaceMember = Depends(viewer), db: Session = Depends(get_db)):
    return db.scalars(
        select(Product)
        .where(Product.workspace_id == m.workspace_id)
        .order_by(Product.created_at.desc())
    ).all()


@router.post("/products", response_model=ProductOut, status_code=201)
def create_product(
    data: ProductIn, m: WorkspaceMember = Depends(editor), db: Session = Depends(get_db)
):
    item = Product(**data.model_dump(mode="json"), workspace_id=m.workspace_id)
    return save(db, m, item, "create_product")


@router.put("/products/{item_id}", response_model=ProductOut)
def update_product(
    item_id: uuid.UUID,
    data: ProductIn,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    item = owned(db, Product, item_id, m.workspace_id)
    for key, value in data.model_dump(mode="json").items():
        setattr(item, key, value)
    return save(db, m, item, "update_product")


@router.delete("/products/{item_id}", status_code=204)
def delete_product(
    item_id: uuid.UUID, m: WorkspaceMember = Depends(editor), db: Session = Depends(get_db)
):
    remove(db, m, owned(db, Product, item_id, m.workspace_id), "delete_product")


@router.post("/products/{item_id}/media", response_model=ProductOut)
def upload_media(
    item_id: uuid.UUID,
    file: UploadFile,
    m: WorkspaceMember = Depends(editor),
    db: Session = Depends(get_db),
):
    item = owned(db, Product, item_id, m.workspace_id)
    suffix, data = read_upload(file, MEDIA_TYPES)
    key = storage.save(m.workspace_id, "media", suffix, data)
    item.media_assets = [*item.media_assets, key]
    return save(db, m, item, "upload_media")


@router.get("/files/{path:path}")
def get_file(path: str, m: WorkspaceMember = Depends(viewer)):
    try:
        file = storage.path_of(f"{m.workspace_id}/{path}")
        root = storage.path_of(str(m.workspace_id))
    except ValueError:
        raise HTTPException(404, "Không tìm thấy") from None
    if not file.is_relative_to(root) or not file.is_file():
        raise HTTPException(404, "Không tìm thấy")
    return FileResponse(file)
