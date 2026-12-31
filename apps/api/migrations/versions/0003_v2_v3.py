"""Đăng bài, chỉ số, bình luận, phiên bản prompt."""

from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.execute("ALTER TABLE social_accounts ADD COLUMN external_id VARCHAR(150)")
    op.execute(
        """
        CREATE TABLE content_analytics (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            content_id UUID NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
            platform VARCHAR(20) NOT NULL CHECK (platform IN ('tiktok', 'facebook')),
            views INT NOT NULL DEFAULT 0,
            avg_watch_time_sec DECIMAL(6,2) NOT NULL DEFAULT 0,
            likes INT NOT NULL DEFAULT 0,
            comments INT NOT NULL DEFAULT 0,
            shares INT NOT NULL DEFAULT 0,
            link_clicks INT NOT NULL DEFAULT 0,
            synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (content_id, platform)
        )
        """
    )
    op.execute(
        """
        CREATE TABLE comment_logs (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            content_id UUID NOT NULL REFERENCES content_items(id) ON DELETE CASCADE,
            platform VARCHAR(20) NOT NULL,
            external_comment_id VARCHAR(150) NOT NULL,
            author_name VARCHAR(150),
            comment_text TEXT NOT NULL,
            intent_category VARCHAR(30)
                CHECK (intent_category IN
                       ('price_inquiry', 'praise', 'complaint', 'spam', 'other')),
            ai_reply_text TEXT,
            action_taken VARCHAR(30)
                CHECK (action_taken IN ('replied', 'hidden', 'escalated_human', 'ignored')),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (platform, external_comment_id)
        )
        """
    )
    op.execute(
        """
        CREATE TABLE agent_prompt_versions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
            version_number INT NOT NULL,
            system_prompt TEXT NOT NULL,
            change_note VARCHAR(255),
            created_by UUID REFERENCES users(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (agent_id, version_number)
        )
        """
    )


def downgrade() -> None:
    for table in ("agent_prompt_versions", "comment_logs", "content_analytics"):
        op.execute(f"DROP TABLE {table}")
    op.execute("ALTER TABLE social_accounts DROP COLUMN external_id")
