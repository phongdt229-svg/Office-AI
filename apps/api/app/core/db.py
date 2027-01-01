from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

# Pool phải lớn hơn số luồng của FastAPI (40), nếu không request chờ kết nối sẽ chiếm hết luồng
engine = create_engine(settings.database_url, pool_pre_ping=True, pool_size=20, max_overflow=30)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session
