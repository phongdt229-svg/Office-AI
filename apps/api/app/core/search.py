"""Tìm không phân biệt hoa thường và dấu tiếng Việt, lọc theo khoảng thời gian."""

from sqlalchemy import Select, func, or_


def apply_filters(query: Select, when, columns: list, q: str, since, until) -> Select:
    if since:
        query = query.where(when >= since)
    if until:
        query = query.where(when < until)
    if q.strip():
        escaped = q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        pattern = func.unaccent(f"%{escaped}%")
        query = query.where(or_(*(func.unaccent(c).ilike(pattern, escape="\\") for c in columns)))
    return query
