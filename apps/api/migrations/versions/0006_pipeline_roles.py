"""Vai trong dây chuyền của nhân viên, và ai làm bước nào."""

from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade() -> None:
    op.execute("ALTER TABLE ai_agents ADD COLUMN pipeline_role VARCHAR(20)")
    op.execute(
        "ALTER TABLE run_steps ADD COLUMN agent_id UUID REFERENCES ai_agents(id) ON DELETE SET NULL"
    )


def downgrade() -> None:
    op.execute("ALTER TABLE run_steps DROP COLUMN agent_id")
    op.execute("ALTER TABLE ai_agents DROP COLUMN pipeline_role")
