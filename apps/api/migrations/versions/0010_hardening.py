"""Thu hồi phiên và lời mời thành viên."""

from alembic import op

revision = "0010"
down_revision = "0009"


def upgrade() -> None:
    op.execute("ALTER TABLE users ADD COLUMN token_version integer NOT NULL DEFAULT 0")
    op.execute("ALTER TABLE refresh_tokens ADD COLUMN rotated_at timestamptz")
    op.execute("ALTER TABLE workspace_members ADD COLUMN invited boolean NOT NULL DEFAULT false")


def downgrade() -> None:
    # Lời mời chưa được đồng ý không được biến thành thành viên thật
    op.execute("DELETE FROM workspace_members WHERE invited")
    op.execute("ALTER TABLE workspace_members DROP COLUMN invited")
    op.execute("ALTER TABLE refresh_tokens DROP COLUMN rotated_at")
    op.execute("ALTER TABLE users DROP COLUMN token_version")
