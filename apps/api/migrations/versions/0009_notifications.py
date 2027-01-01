"""Thông báo trên web thay cho Telegram."""

from alembic import op

revision = "0009"
down_revision = "0008"


def upgrade() -> None:
    op.execute("DROP TABLE notification_channels")
    op.execute("""
        CREATE TABLE notifications (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            content_id uuid REFERENCES content_items(id) ON DELETE CASCADE,
            message text NOT NULL,
            created_at timestamptz NOT NULL DEFAULT clock_timestamp()
        )
    """)
    op.execute("CREATE INDEX notifications_recent ON notifications (workspace_id, created_at DESC)")
    op.execute("ALTER TABLE workspace_members ADD COLUMN notifications_read_at timestamptz")


def downgrade() -> None:
    op.execute("ALTER TABLE workspace_members DROP COLUMN notifications_read_at")
    op.execute("DROP TABLE notifications")
    op.execute("""
        CREATE TABLE notification_channels (
            id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
            workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
            user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            channel varchar(20) NOT NULL CHECK (channel IN ('telegram', 'email')),
            address varchar(255) NOT NULL,
            is_enabled boolean NOT NULL DEFAULT true,
            UNIQUE (workspace_id, channel, address)
        )
    """)
