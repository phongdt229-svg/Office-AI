"""Giới hạn số request xử lý cùng lúc để không bao giờ cạn pool kết nối.

Request đồng bộ có thể giữ kết nối trong lúc chờ luồng, còn luồng lại chờ kết nối. Khi số
request đang xử lý ít hơn số kết nối thì không thể khoá chéo; phần dư xếp hàng mà không giữ gì.
"""

import asyncio

from fastapi.responses import JSONResponse

# Nhỏ hơn pool (50) để còn chỗ cho SSE và tải file, là những kết nối không bị giới hạn
MAX_ACTIVE = 30


class LimitConcurrency:
    def __init__(self, app, limit: int = MAX_ACTIVE):
        self.app = app
        self.slots = asyncio.Semaphore(limit)

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        # SSE và tải file kéo dài nhưng không giữ kết nối database, không được chiếm chỗ
        if scope["type"] != "http" or path.endswith("/office/stream") or "/media/" in path:
            return await self.app(scope, receive, send)
        async with self.slots:
            await self.app(scope, receive, send)


MAX_JSON = 1024 * 1024
# File tối đa 50MB (kiểm tra ở catalog) cộng phần bao của multipart
MAX_FILE_BODY = 51 * 1024 * 1024


class LimitBody:
    """Từ chối thân request quá lớn trước khi đọc vào bộ nhớ hay đĩa."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        headers = dict(scope["headers"])
        path = scope["path"]
        upload = path.endswith("/media") or "/brand-kit/" in path
        length = headers.get(b"content-length")
        if length is None:
            # Không khai báo độ dài thì không kiểm tra trước được
            if b"transfer-encoding" in headers:
                return await self.reject(411, "Thiếu Content-Length", scope, receive, send)
        elif not length.isdigit() or int(length) > (MAX_FILE_BODY if upload else MAX_JSON):
            return await self.reject(413, "Dữ liệu gửi lên quá lớn", scope, receive, send)
        await self.app(scope, receive, send)

    @staticmethod
    async def reject(status: int, detail: str, scope, receive, send):
        await JSONResponse({"detail": detail}, status_code=status)(scope, receive, send)
