"""Chế độ bảo trì, bật tắt bằng MAINTENANCE_MODE trong .env."""

from fastapi.responses import JSONResponse

from app.core.config import settings


class Maintenance:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        # /api/health vẫn mở để web biết khi nào bảo trì xong
        blocked = (
            scope["type"] == "http" and settings.maintenance_mode and scope["path"] != "/api/health"
        )
        if not blocked:
            return await self.app(scope, receive, send)
        response = JSONResponse(
            {"detail": settings.maintenance_message}, status_code=503, headers={"Retry-After": "60"}
        )
        await response(scope, receive, send)
