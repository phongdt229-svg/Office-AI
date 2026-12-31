CREATE EXTENSION IF NOT EXISTS vector;

-- Xác thực & phân quyền
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    avatar_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON refresh_tokens (user_id);

CREATE TABLE workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE workspace_members (
    workspace_id UUID REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'editor', 'viewer')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX ON workspace_members (user_id);

-- Brand kit, sản phẩm
CREATE TABLE brand_kits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
    brand_name VARCHAR(150) NOT NULL,
    logo_url TEXT,
    color_palette JSONB NOT NULL DEFAULT '[]',
    tone_of_voice TEXT,
    banned_keywords TEXT[] NOT NULL DEFAULT '{}',
    pronunciation_dict JSONB NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    price DECIMAL(12,2),
    usp TEXT,
    promotion_info TEXT,
    purchase_url TEXT,
    media_assets JSONB NOT NULL DEFAULT '[]',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON products (workspace_id);

-- Phòng ban & agent
CREATE TABLE departments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    color_theme VARCHAR(20) NOT NULL DEFAULT '#3B82F6',
    zone_position JSONB NOT NULL DEFAULT '{"x": 0, "y": 0, "z": 0}',
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON departments (workspace_id);

CREATE TABLE ai_agents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    role_title VARCHAR(100) NOT NULL,
    system_prompt TEXT NOT NULL,
    provider VARCHAR(50) NOT NULL DEFAULT 'google',
    model_name VARCHAR(100) NOT NULL,
    temperature DECIMAL(3,2) NOT NULL DEFAULT 0.70,
    tools_config JSONB NOT NULL DEFAULT '[]',
    avatar_model_url TEXT,
    desk_position JSONB NOT NULL DEFAULT '{"x": 0, "y": 0, "z": 0, "rotY": 0}',
    current_action VARCHAR(50) NOT NULL DEFAULT 'idle',
    status VARCHAR(20) NOT NULL DEFAULT 'idle'
        CHECK (status IN ('idle', 'working', 'waiting_approval', 'budget_paused', 'error')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON ai_agents (department_id);

-- Workflow
CREATE TABLE workflows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    require_human_approval BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE workflow_nodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
    agent_id UUID REFERENCES ai_agents(id) ON DELETE SET NULL,
    step_order INT NOT NULL,
    node_type VARCHAR(50) NOT NULL,
    config JSONB NOT NULL DEFAULT '{}',
    UNIQUE (workflow_id, step_order)
);

CREATE TABLE workflow_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
    triggered_by VARCHAR(50) NOT NULL DEFAULT 'manual',
    status VARCHAR(30) NOT NULL DEFAULT 'running'
        CHECK (status IN ('running', 'waiting_approval', 'completed', 'failed',
                          'paused_budget', 'cancelled', 'rejected')),
    total_cost_usd DECIMAL(10,6) NOT NULL DEFAULT 0,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);
CREATE INDEX ON workflow_runs (workflow_id, started_at DESC);

CREATE TABLE run_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
    node_id UUID REFERENCES workflow_nodes(id) ON DELETE SET NULL,
    step_type VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    input JSONB NOT NULL DEFAULT '{}',
    output JSONB,
    error_message TEXT,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);
CREATE INDEX ON run_steps (run_id);

-- Nội dung
CREATE TABLE content_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    run_id UUID REFERENCES workflow_runs(id) ON DELETE SET NULL,
    product_id UUID REFERENCES products(id) ON DELETE SET NULL,
    topic VARCHAR(255),
    idea_text TEXT,
    script_json JSONB,
    video_url TEXT,
    caption TEXT,
    hashtags TEXT[] NOT NULL DEFAULT '{}',
    idea_embedding vector(768),
    scheduled_publish_at TIMESTAMPTZ,
    approval_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (approval_status IN ('pending', 'approved', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON content_items (workspace_id, approval_status);

CREATE TABLE scene_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_id UUID NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
    scene_index INT NOT NULL,
    asset_type VARCHAR(20) NOT NULL CHECK (asset_type IN ('audio', 'image', 'clip')),
    url TEXT NOT NULL,
    input_hash VARCHAR(64) NOT NULL,  -- đầu vào không đổi thì dùng lại, không tính tiền
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (content_id, scene_index, asset_type)
);

CREATE TABLE social_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    platform VARCHAR(20) NOT NULL CHECK (platform IN ('tiktok', 'facebook')),
    account_name VARCHAR(150),
    access_token_encrypted TEXT NOT NULL,
    token_expires_at TIMESTAMPTZ,
    is_connected BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE publications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    content_id UUID NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
    social_account_id UUID NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'publishing', 'published', 'failed')),
    external_post_id VARCHAR(150),
    error_message TEXT,
    published_at TIMESTAMPTZ,
    UNIQUE (content_id, social_account_id)
);

-- Thông báo, audit
CREATE TABLE notification_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    channel VARCHAR(20) NOT NULL CHECK (channel IN ('telegram', 'email')),
    address VARCHAR(255) NOT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (workspace_id, channel, address)
);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    target_entity VARCHAR(100),
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON audit_logs (workspace_id, created_at DESC);

-- FinOps. Giá tính trên 1 triệu đơn vị (token, ký tự, giây, ảnh)
CREATE TABLE ai_model_pricing (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(50) NOT NULL,
    model_name VARCHAR(100) UNIQUE NOT NULL,
    unit_type VARCHAR(20) NOT NULL CHECK (unit_type IN ('token', 'character', 'second', 'image')),
    input_price_per_million DECIMAL(16,6) NOT NULL DEFAULT 0,
    output_price_per_million DECIMAL(16,6) NOT NULL DEFAULT 0,
    cached_price_per_million DECIMAL(16,6) NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    run_id UUID REFERENCES workflow_runs(id) ON DELETE SET NULL,  -- giữ log chi phí khi xoá run
    agent_id UUID REFERENCES ai_agents(id) ON DELETE SET NULL,
    model_name VARCHAR(100) NOT NULL,
    input_units INT NOT NULL DEFAULT 0,
    output_units INT NOT NULL DEFAULT 0,
    cached_units INT NOT NULL DEFAULT 0,
    cost_usd DECIMAL(10,6) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX ON usage_logs (workspace_id, created_at);

CREATE TABLE budget_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
    daily_limit_usd DECIMAL(10,2) NOT NULL DEFAULT 5.00,
    monthly_limit_usd DECIMAL(10,2) NOT NULL DEFAULT 100.00,
    auto_pause_on_limit BOOLEAN NOT NULL DEFAULT TRUE,
    alert_webhook_url TEXT
);
