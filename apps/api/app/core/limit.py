"""Giới hạn số request xử lý cùng lúc để không bao giờ cạn pool kết nối.

Request đồng bộ có thể giữ kết nối trong lúc chờ luồng, còn luồng lại chờ kết nối. Khi số
request đang xử lý ít hơn số kết nối thì không thể khoá chéo; phần dư xếp hàng mà không giữ gì.
"""

import asyncio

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
