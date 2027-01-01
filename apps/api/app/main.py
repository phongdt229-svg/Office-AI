import logging

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError

from app.core.config import settings
from app.core.limit import LimitBody, LimitConcurrency
from app.core.maintenance import Maintenance
from app.routers import (
    auth,
    catalog,
    community,
    content,
    costs,
    growth,
    notifications,
    office,
    workspaces,
)
from app.services.ai import BudgetExceeded

logger = logging.getLogger(__name__)

app = FastAPI(
    title="AI Marketing Office API",
    docs_url="/api/docs" if settings.api_docs else None,
    openapi_url="/api/openapi.json" if settings.api_docs else None,
    redoc_url=None,
)
app.add_middleware(LimitConcurrency)
app.add_middleware(LimitBody)
app.add_middleware(Maintenance)
for module in (auth, workspaces, catalog, costs, content, growth, community, office, notifications):
    app.include_router(module.router, prefix="/api")


@app.exception_handler(BudgetExceeded)
def budget_exceeded(_: Request, exc: BudgetExceeded):
    return JSONResponse({"detail": str(exc)}, status_code=402)


@app.exception_handler(DataError)
def bad_data(_: Request, exc: DataError):
    # Ký tự NUL, số vượt giới hạn cột...: lỗi của dữ liệu gửi lên, không phải của máy chủ
    logger.warning("Dữ liệu bị database từ chối: %s", exc.orig)
    return JSONResponse({"detail": "Dữ liệu không hợp lệ"}, status_code=422)


@app.get("/api/health")
def health():
    if settings.maintenance_mode:
        return {"status": "ok", "maintenance": True, "message": settings.maintenance_message}
    return {"status": "ok"}
