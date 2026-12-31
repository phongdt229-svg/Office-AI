"""Đặt chỗ ngân sách, bảng giá model, lịch chạy."""

from alembic import op

revision = "0002"
down_revision = "0001"

# USD / 1 triệu token, giá paid tier áp dụng từ 01/01/2027
# https://ai.google.dev/gemini-api/docs/pricing (xem ngày 31/12/2026)
PRICES = [
    ("gemini-3.5-flash-lite", 0.30, 2.50, 0.03),
    ("gemini-3.8-flash", 1.50, 7.50, 0.15),
    ("gemini-3.8-flash-lite-tts", 1.00, 12.00, 0),
    ("gemini-nano-banana-3", 1.50, 30.00, 0),
    ("gemini-embedding-2", 0.20, 0, 0),
]


def upgrade() -> None:
    op.execute(
        "ALTER TABLE usage_logs ADD COLUMN status VARCHAR(10) NOT NULL DEFAULT 'done' "
        "CHECK (status IN ('reserved', 'done'))"
    )
    op.execute(
        """
        CREATE TABLE schedules (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
            cron_expression VARCHAR(100) NOT NULL,
            timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
            input_mode VARCHAR(20) NOT NULL DEFAULT 'auto'
                CHECK (input_mode IN ('auto', 'keyword')),
            default_keywords TEXT,
            next_run_at TIMESTAMPTZ,
            is_enabled BOOLEAN NOT NULL DEFAULT TRUE
        )
        """
    )
    for name, input_price, output_price, cached_price in PRICES:
        op.execute(
            "INSERT INTO ai_model_pricing (provider, model_name, unit_type, "
            "input_price_per_million, output_price_per_million, cached_price_per_million) "
            f"VALUES ('google', '{name}', 'token', {input_price}, {output_price}, {cached_price})"
        )


def downgrade() -> None:
    op.execute("DROP TABLE schedules")
    op.execute("ALTER TABLE usage_logs DROP COLUMN status")
    op.execute("DELETE FROM ai_model_pricing")
