"""API cho test giao diện: database riêng, làm mới mỗi lần chạy, mọi dịch vụ ngoài giả lập."""

import os
import sys
import tempfile
from pathlib import Path

API = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(API))
BASE = os.environ.get(
    "E2E_DATABASE_SERVER", "postgresql+psycopg://office:office_dev@127.0.0.1:5432"
)

os.environ.update(
    DATABASE_URL=f"{BASE}/office_ai_e2e",
    JWT_SECRET="e2e-secret-e2e-secret-e2e-secret-1234",
    STORAGE_DIR=tempfile.mkdtemp(prefix="office-e2e-"),
    TASKS_EAGER="true",
    GEMINI_API_KEY="",
    PUBLISH_LIVE="false",
    COOKIE_SECURE="false",
    MAINTENANCE_MODE="false",
    ALLOW_REGISTRATION="true",
    TRUST_PROXY_IP="false",
)

import uvicorn  # noqa: E402
from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402

admin = create_engine(f"{BASE}/office_ai", isolation_level="AUTOCOMMIT")
with admin.connect() as conn:
    conn.execute(text("DROP DATABASE IF EXISTS office_ai_e2e WITH (FORCE)"))
    conn.execute(text("CREATE DATABASE office_ai_e2e"))
admin.dispose()
command.upgrade(Config(str(API / "alembic.ini")), "head")
uvicorn.run("app.main:app", port=8100, log_level="warning")
