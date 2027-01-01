"""Chọn mức dùng Gemini cho từng không gian làm việc."""

from alembic import op

revision = "0008"
down_revision = "0007"


def upgrade() -> None:
    op.execute("""
        ALTER TABLE workspaces ADD COLUMN ai_mode varchar(10) NOT NULL DEFAULT 'full'
        CHECK (ai_mode IN ('fake', 'script', 'full'))
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE workspaces DROP COLUMN ai_mode")
