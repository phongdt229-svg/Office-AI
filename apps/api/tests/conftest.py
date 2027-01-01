"""Test chạy trên PostgreSQL thật, trong database riêng office_ai_test."""

import os

os.environ.setdefault("JWT_SECRET", "test-secret-test-secret-test-secret-1234")
# Test không bao giờ gọi dịch vụ thật, dù .env có khoá; .env đang dùng cũng không được đổi kết quả
os.environ.update(
    GEMINI_API_KEY="",
    PUBLISH_LIVE="false",
    MAINTENANCE_MODE="false",
    ALLOW_REGISTRATION="true",
    COOKIE_SECURE="false",
    TRUST_PROXY_IP="false",
    API_DOCS="false",
    REGISTER_HOURLY_LIMIT="30",
)

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, make_url, text
from sqlalchemy.orm import sessionmaker

from app.core.config import ROOT, settings
from app.core.db import get_db
from app.main import app

TEST_DB = "office_ai_test"
test_url = make_url(settings.database_url).set(database=TEST_DB)


@pytest.fixture(scope="session")
def engine():
    admin = create_engine(settings.database_url, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f"DROP DATABASE IF EXISTS {TEST_DB} WITH (FORCE)"))
        conn.execute(text(f"CREATE DATABASE {TEST_DB}"))
    admin.dispose()

    config = Config(str(ROOT / "apps" / "api" / "alembic.ini"))
    config.attributes["url"] = test_url
    command.upgrade(config, "head")

    engine = create_engine(test_url)
    yield engine
    engine.dispose()


@pytest.fixture
def client_factory(engine):
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE users, login_attempts CASCADE"))
    session_factory = sessionmaker(engine, expire_on_commit=False)

    def override():
        with session_factory() as session:
            yield session

    app.dependency_overrides[get_db] = override
    yield lambda: TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def client(client_factory):
    return client_factory()
