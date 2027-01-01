"""Model ORM cho phần đã có API. Schema đầy đủ nằm trong migrations/."""

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Numeric, String, Text, func, text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


def uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(primary_key=True, server_default=text("gen_random_uuid()"))


def now_column() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now())


class User(Base):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = uuid_pk()
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(150))
    is_active: Mapped[bool] = mapped_column(server_default=text("true"))
    # Tăng lên để vô hiệu mọi access token đã cấp
    token_version: Mapped[int] = mapped_column(server_default=text("0"))
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = now_column()


class Workspace(Base):
    __tablename__ = "workspaces"

    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(String(150))
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    # fake: giả lập hết; script: Gemini chỉ viết chữ, video giả; full: Gemini làm tất cả
    ai_mode: Mapped[str] = mapped_column(String(10), server_default=text("'full'"))
    created_at: Mapped[datetime] = now_column()


class WorkspaceMember(Base):
    __tablename__ = "workspace_members"

    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"), primary_key=True)
    role: Mapped[str] = mapped_column(String(20))
    joined_at: Mapped[datetime] = now_column()
    # true: đã được mời nhưng chưa đồng ý, chưa có quyền gì
    invited: Mapped[bool] = mapped_column(server_default=text("false"))
    notifications_read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    workspace: Mapped[Workspace] = relationship()


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id: Mapped[uuid.UUID] = uuid_pk()
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Chỉ có khi token bị đổi lấy token mới (khác với đăng xuất)
    rotated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = now_column()


class Department(Base):
    __tablename__ = "departments"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"))
    name: Mapped[str] = mapped_column(String(100))
    description: Mapped[str | None]
    color_theme: Mapped[str] = mapped_column(String(20), server_default=text("'#3B82F6'"))
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = now_column()


class Agent(Base):
    __tablename__ = "ai_agents"

    id: Mapped[uuid.UUID] = uuid_pk()
    department_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("departments.id"))
    name: Mapped[str] = mapped_column(String(100))
    role_title: Mapped[str] = mapped_column(String(100))
    system_prompt: Mapped[str]
    model_name: Mapped[str] = mapped_column(String(100))
    temperature: Mapped[Decimal] = mapped_column(Numeric(3, 2), server_default=text("0.70"))
    status: Mapped[str] = mapped_column(String(20), server_default=text("'idle'"))
    current_action: Mapped[str] = mapped_column(String(50), server_default=text("'idle'"))
    # manager | writer | media | editor
    pipeline_role: Mapped[str | None] = mapped_column(String(20))
    created_at: Mapped[datetime] = now_column()


class BrandKit(Base):
    __tablename__ = "brand_kits"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"), unique=True)
    brand_name: Mapped[str] = mapped_column(String(150))
    logo_url: Mapped[str | None]
    music_url: Mapped[str | None]
    color_palette: Mapped[list] = mapped_column(JSONB, server_default=text("'[]'"))
    tone_of_voice: Mapped[str | None]
    banned_keywords: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    pronunciation_dict: Mapped[dict] = mapped_column(JSONB, server_default=text("'{}'"))


class Product(Base):
    __tablename__ = "products"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"))
    name: Mapped[str] = mapped_column(String(200))
    price: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    usp: Mapped[str | None]
    promotion_info: Mapped[str | None]
    purchase_url: Mapped[str | None]
    media_assets: Mapped[list] = mapped_column(JSONB, server_default=text("'[]'"))
    is_active: Mapped[bool] = mapped_column(server_default=text("true"))
    created_at: Mapped[datetime] = now_column()


class ModelPricing(Base):
    __tablename__ = "ai_model_pricing"

    id: Mapped[uuid.UUID] = uuid_pk()
    model_name: Mapped[str] = mapped_column(String(100), unique=True)
    input_price_per_million: Mapped[Decimal] = mapped_column(Numeric(16, 6))
    output_price_per_million: Mapped[Decimal] = mapped_column(Numeric(16, 6))
    cached_price_per_million: Mapped[Decimal] = mapped_column(Numeric(16, 6))


class UsageLog(Base):
    __tablename__ = "usage_logs"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"))
    run_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("workflow_runs.id"))
    agent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("ai_agents.id"))
    model_name: Mapped[str] = mapped_column(String(100))
    input_units: Mapped[int] = mapped_column(server_default=text("0"))
    output_units: Mapped[int] = mapped_column(server_default=text("0"))
    cached_units: Mapped[int] = mapped_column(server_default=text("0"))
    cost_usd: Mapped[Decimal] = mapped_column(Numeric(10, 6))
    status: Mapped[str] = mapped_column(String(10), server_default=text("'done'"))
    created_at: Mapped[datetime] = now_column()


class BudgetConfig(Base):
    __tablename__ = "budget_configs"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"), unique=True)
    daily_limit_usd: Mapped[Decimal] = mapped_column(Numeric(10, 2), server_default=text("5"))
    monthly_limit_usd: Mapped[Decimal] = mapped_column(Numeric(10, 2), server_default=text("100"))
    auto_pause_on_limit: Mapped[bool] = mapped_column(server_default=text("true"))


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"))
    user_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str] = mapped_column(String(100))
    target_entity: Mapped[str | None] = mapped_column(String(100))
    meta: Mapped[dict] = mapped_column("metadata", JSONB, server_default=text("'{}'"))
    created_at: Mapped[datetime] = now_column()


class Workflow(Base):
    __tablename__ = "workflows"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"))
    name: Mapped[str] = mapped_column(String(150))


class WorkflowRun(Base):
    __tablename__ = "workflow_runs"

    id: Mapped[uuid.UUID] = uuid_pk()
    workflow_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workflows.id"))
    triggered_by: Mapped[str] = mapped_column(String(50), server_default=text("'manual'"))
    status: Mapped[str] = mapped_column(String(30), server_default=text("'running'"))
    total_cost_usd: Mapped[Decimal] = mapped_column(Numeric(10, 6), server_default=text("0"))
    started_at: Mapped[datetime] = now_column()
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class RunStep(Base):
    __tablename__ = "run_steps"

    id: Mapped[uuid.UUID] = uuid_pk()
    run_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workflow_runs.id"))
    step_type: Mapped[str] = mapped_column(String(50))
    agent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("ai_agents.id"))
    status: Mapped[str] = mapped_column(String(20), server_default=text("'pending'"))
    error_message: Mapped[str | None]
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ContentItem(Base):
    __tablename__ = "content_items"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"))
    run_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("workflow_runs.id"))
    product_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("products.id"))
    topic: Mapped[str | None] = mapped_column(String(255))
    script_json: Mapped[dict | None] = mapped_column(JSONB)
    video_url: Mapped[str | None]
    caption: Mapped[str | None]
    hashtags: Mapped[list[str]] = mapped_column(ARRAY(Text), server_default=text("'{}'"))
    approval_status: Mapped[str] = mapped_column(String(20), server_default=text("'pending'"))
    scheduled_publish_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = now_column()


class SceneAsset(Base):
    __tablename__ = "scene_assets"

    id: Mapped[uuid.UUID] = uuid_pk()
    content_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("content_items.id"))
    scene_index: Mapped[int]
    asset_type: Mapped[str] = mapped_column(String(20))
    url: Mapped[str]
    input_hash: Mapped[str] = mapped_column(String(64))


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"))
    content_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("content_items.id"))
    message: Mapped[str]
    created_at: Mapped[datetime] = now_column()


class Schedule(Base):
    __tablename__ = "schedules"

    id: Mapped[uuid.UUID] = uuid_pk()
    workflow_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workflows.id"))
    cron_expression: Mapped[str] = mapped_column(String(100))
    timezone: Mapped[str] = mapped_column(String(50), server_default=text("'Asia/Ho_Chi_Minh'"))
    input_mode: Mapped[str] = mapped_column(String(20), server_default=text("'auto'"))
    default_keywords: Mapped[str | None]
    next_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_enabled: Mapped[bool] = mapped_column(server_default=text("true"))


class SocialAccount(Base):
    __tablename__ = "social_accounts"

    id: Mapped[uuid.UUID] = uuid_pk()
    workspace_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("workspaces.id"))
    platform: Mapped[str] = mapped_column(String(20))
    account_name: Mapped[str | None] = mapped_column(String(150))
    external_id: Mapped[str | None] = mapped_column(String(150))
    access_token_encrypted: Mapped[str]
    is_connected: Mapped[bool] = mapped_column(server_default=text("true"))


class Publication(Base):
    __tablename__ = "publications"

    id: Mapped[uuid.UUID] = uuid_pk()
    content_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("content_items.id"))
    social_account_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("social_accounts.id"))
    status: Mapped[str] = mapped_column(String(20), server_default=text("'pending'"))
    external_post_id: Mapped[str | None] = mapped_column(String(150))
    error_message: Mapped[str | None]
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Analytics(Base):
    __tablename__ = "content_analytics"

    id: Mapped[uuid.UUID] = uuid_pk()
    content_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("content_items.id"))
    platform: Mapped[str] = mapped_column(String(20))
    views: Mapped[int] = mapped_column(server_default=text("0"))
    likes: Mapped[int] = mapped_column(server_default=text("0"))
    comments: Mapped[int] = mapped_column(server_default=text("0"))
    shares: Mapped[int] = mapped_column(server_default=text("0"))
    link_clicks: Mapped[int] = mapped_column(server_default=text("0"))
    synced_at: Mapped[datetime] = now_column()


class CommentLog(Base):
    __tablename__ = "comment_logs"

    id: Mapped[uuid.UUID] = uuid_pk()
    content_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("content_items.id"))
    platform: Mapped[str] = mapped_column(String(20))
    external_comment_id: Mapped[str] = mapped_column(String(150))
    author_name: Mapped[str | None] = mapped_column(String(150))
    comment_text: Mapped[str]
    intent_category: Mapped[str | None] = mapped_column(String(30))
    ai_reply_text: Mapped[str | None]
    action_taken: Mapped[str | None] = mapped_column(String(30))
    created_at: Mapped[datetime] = now_column()


class PromptVersion(Base):
    __tablename__ = "agent_prompt_versions"

    id: Mapped[uuid.UUID] = uuid_pk()
    agent_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("ai_agents.id"))
    version_number: Mapped[int]
    system_prompt: Mapped[str]
    change_note: Mapped[str | None] = mapped_column(String(255))
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = now_column()


class LoginAttempt(Base):
    __tablename__ = "login_attempts"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = now_column()
