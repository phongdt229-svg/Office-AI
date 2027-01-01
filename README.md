# AI Marketing Office

- Đặc tả: [ai_marketing_office.md](ai_marketing_office.md)
- Kế hoạch: [PLAN.md](PLAN.md)

## Chạy local (PowerShell)

Cần Python 3.12, Node 24, Docker Desktop, FFmpeg (có trong PATH).

Lần đầu:

```powershell
Copy-Item .env.example .env      # rồi điền JWT_SECRET
docker compose up -d
cd apps/api
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\alembic upgrade head
cd ../web
npm install
```

Hằng ngày, mỗi lệnh một terminal:

```powershell
cd apps/api; .venv\Scripts\uvicorn app.main:app --reload   # đặt API_DOCS=true trong .env để xem /api/docs
cd apps/web; npm run dev                                    # http://localhost:3000
cd apps/api; .venv\Scripts\celery -A app.worker.celery worker --pool=solo   # dựng video, đăng bài
cd apps/api; .venv\Scripts\celery -A app.worker.celery beat                  # lịch tự động
```

Sau khi kéo code mới: `docker compose up -d`, `pip install -r requirements.txt`, `alembic upgrade head`, `npm install`.

## Dùng dịch vụ thật (điền vào `.env`, rồi khởi động lại API và worker)

| Biến | Tác dụng | Để trống / false |
|---|---|---|
| `GEMINI_API_KEY` | Gọi Gemini thật | Giả lập: video nền màu, không tiếng |
| `PUBLISH_LIVE=true` | Đăng thật lên Facebook/TikTok | Đăng giả lập |

Đặt `AI_SIMULATE=true` để chạy giả lập mà không cần xoá key. Gemini đã chạy thử được. Facebook, TikTok thật **chưa được thử**. Nên đặt hạn mức thấp ở tab Chi phí trước lần chạy đầu.

## Giới hạn và bảo mật

| Biến | Tác dụng | Mặc định |
|---|---|---|
| `TRUST_PROXY_IP=true` | Giới hạn đăng nhập, đăng ký theo IP. Chỉ bật khi reverse proxy **ghi đè** `X-Forwarded-For` | `false` |
| `REGISTER_HOURLY_LIMIT` | Số đăng ký mỗi giờ khi không biết IP | `30` |
| `API_DOCS=true` | Mở `/api/docs` | `false` |

Bị báo "Thử quá nhiều lần": chờ 15 phút, hoặc xoá bộ đếm bằng `docker compose exec db psql -U office -d office_ai -c "delete from login_attempts"`.

## Bảo trì

Đặt `MAINTENANCE_MODE=true` trong `.env` rồi khởi động lại API, worker và beat. Web đang chạy tự chuyển sang trang bảo trì trong khoảng 20 giây, không cần build lại. Đặt `false` rồi khởi động lại để mở. Lời nhắn đổi bằng `MAINTENANCE_MESSAGE`.

## Kiểm tra

```powershell
cd apps/api; .venv\Scripts\pytest; .venv\Scripts\ruff check .
cd apps/web; npm test; npm run typecheck; npm run build
cd apps/web; npm run e2e    # test giao diện bằng Chrome, dùng database và cổng riêng
```

PostgreSQL ở cổng 5432, Redis ở cổng 6380 (tránh trùng Redis của dự án khác).
