"""Unit test, không cần database."""

import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi import HTTPException

from app.core.config import settings
from app.core.deps import ROLE_RANK, require_role
from app.core.limit import LimitConcurrency
from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_refresh_token,
    new_refresh_token,
    password_hasher,
)
from app.models import WorkspaceMember


def test_access_token_round_trip():
    user_id = uuid.uuid4()
    assert decode_access_token(create_access_token(user_id, 3)) == (user_id, 3)


def test_expired_token_is_rejected():
    token = jwt.encode(
        {"sub": str(uuid.uuid4()), "exp": datetime.now(UTC) - timedelta(seconds=1)},
        settings.jwt_secret,
        algorithm="HS256",
    )
    with pytest.raises(jwt.ExpiredSignatureError):
        decode_access_token(token)


def test_token_signed_with_another_key_is_rejected():
    token = jwt.encode(
        {"sub": str(uuid.uuid4()), "exp": datetime.now(UTC) + timedelta(minutes=5)},
        "another-secret-another-secret-another-secret",
        algorithm="HS256",
    )
    with pytest.raises(jwt.InvalidSignatureError):
        decode_access_token(token)


def test_password_is_hashed_and_verifiable():
    hashed = password_hasher.hash("mat-khau-123")
    assert "mat-khau-123" not in hashed
    assert password_hasher.verify("mat-khau-123", hashed)
    assert not password_hasher.verify("sai", hashed)


def test_refresh_tokens_are_unique_and_stored_as_hash():
    first, second = new_refresh_token(), new_refresh_token()
    assert first != second
    assert len(hash_refresh_token(first)) == 64
    assert hash_refresh_token(first) != first


class FakeDb:
    def __init__(self, member):
        self.member = member

    def get(self, *_):
        return self.member

    def commit(self):
        pass


class FakeUser:
    id = uuid.uuid4()


@pytest.mark.parametrize("minimum", ROLE_RANK)
@pytest.mark.parametrize("role", ROLE_RANK)
def test_role_matrix(role, minimum):
    check = require_role(minimum)
    db = FakeDb(WorkspaceMember(role=role))
    if ROLE_RANK[role] >= ROLE_RANK[minimum]:
        assert check(uuid.uuid4(), FakeUser(), db).role == role
    else:
        with pytest.raises(HTTPException) as error:
            check(uuid.uuid4(), FakeUser(), db)
        assert error.value.status_code == 403


def test_limit_concurrency_queues_extra_requests_but_not_streams():
    active, peak = 0, 0

    async def app(scope, receive, send):
        nonlocal active, peak
        active += 1
        peak = max(peak, active)
        await asyncio.sleep(0.01)
        active -= 1

    async def run(path):
        nonlocal peak
        peak = 0
        limited = LimitConcurrency(app, limit=2)
        scope = {"type": "http", "path": path}
        await asyncio.gather(*(limited(scope, None, None) for _ in range(5)))
        return peak

    assert asyncio.run(run("/api/workspaces/x/content")) == 2
    assert asyncio.run(run("/api/workspaces/x/office/stream")) == 5
