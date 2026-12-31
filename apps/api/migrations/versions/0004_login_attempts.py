"""Ghi lại lần đăng nhập để giới hạn dò mật khẩu."""

from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade() -> None:
    op.execute(
        "CREATE TABLE login_attempts (id BIGSERIAL PRIMARY KEY, email VARCHAR(255) NOT NULL, "
        "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"
    )
    op.execute("CREATE INDEX ON login_attempts (email, created_at)")


def downgrade() -> None:
    op.execute("DROP TABLE login_attempts")
