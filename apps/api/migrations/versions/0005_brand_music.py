"""Nhạc nền của thương hiệu."""

from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade() -> None:
    op.execute("ALTER TABLE brand_kits ADD COLUMN music_url TEXT")


def downgrade() -> None:
    op.execute("ALTER TABLE brand_kits DROP COLUMN music_url")
