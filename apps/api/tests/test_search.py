"""Tìm kiếm và lọc theo ngày ở các trang danh sách."""

from datetime import UTC, datetime, timedelta

from app.models import ContentItem
from tests.test_features import isolated, setup  # noqa: F401


def test_content_search_ignores_accents_and_filters_by_date(client, engine):
    from sqlalchemy.orm import Session

    headers, base, workspace_id = setup(client)
    now = datetime.now(UTC)
    with Session(engine) as db:
        db.add(ContentItem(workspace_id=workspace_id, topic="Áo khoác gió", created_at=now))
        old = now - timedelta(days=10)
        db.add(ContentItem(workspace_id=workspace_id, topic="Giảm 50% đồng hồ", created_at=old))
        db.commit()

    def topics(**params):
        res = client.get(f"{base}/content", params=params, headers=headers)
        assert res.status_code == 200, res.text
        return [item["topic"] for item in res.json()]

    assert topics(q="ao khoac") == ["Áo khoác gió"]
    assert topics(q="DONG HO") == ["Giảm 50% đồng hồ"]
    assert topics(q="50%") == ["Giảm 50% đồng hồ"]
    assert topics(q="_") == []  # ký tự đại diện được hiểu là chữ thường
    week = (now - timedelta(days=7)).isoformat()
    assert topics(since=week) == ["Áo khoác gió"]
    assert topics(until=week) == ["Giảm 50% đồng hồ"]
    assert topics(since=week, q="dong ho") == []
