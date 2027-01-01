import uuid

from celery import Celery

from app.core import db as database
from app.core.config import settings
from app.services import publishing, scheduler
from app.workflows import content as pipeline

celery = Celery("office_ai", broker=settings.redis_url)
celery.conf.update(
    task_ignore_result=True,
    task_always_eager=settings.tasks_eager,
    task_acks_late=True,
    broker_connection_retry_on_startup=True,
    timezone="Asia/Ho_Chi_Minh",
)


@celery.task(name="produce_content")
def produce_content(content_id: str, agent_id: str | None = None) -> None:
    with database.SessionLocal() as session:
        pipeline.produce(session, uuid.UUID(content_id), uuid.UUID(agent_id) if agent_id else None)


@celery.task(name="publish_content")
def publish_content(publication_id: str) -> None:
    with database.SessionLocal() as session:
        publishing.publish(session, uuid.UUID(publication_id))


@celery.task(name="run_schedules")
def run_schedules() -> None:
    # Lịch đến hạn trong lúc bảo trì sẽ chạy bù một lần khi mở lại
    if settings.maintenance_mode:
        return
    with database.SessionLocal() as session:
        created = scheduler.tick(session)
    for content_id in created:
        produce_content.delay(str(content_id))


celery.conf.beat_schedule = {"run-schedules": {"task": "run_schedules", "schedule": 60.0}}
