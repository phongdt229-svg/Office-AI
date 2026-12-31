from alembic import context
from sqlalchemy import create_engine

from app.core.config import settings

url = context.config.attributes.get("url", settings.database_url)

with create_engine(url).connect() as connection:
    context.configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()
