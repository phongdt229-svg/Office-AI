# AI Marketing Office

- Đặc tả: [ai_marketing_office.md](ai_marketing_office.md)
- Kế hoạch: [PLAN.md](PLAN.md)

## Chạy local (PowerShell)

Cần Python 3.12, Node 24, Docker Desktop.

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
cd apps/api; .venv\Scripts\uvicorn app.main:app --reload   # http://127.0.0.1:8000/api/docs
cd apps/web; npm run dev                                    # http://localhost:3000
```

## Kiểm tra

```powershell
cd apps/api; .venv\Scripts\pytest; .venv\Scripts\ruff check .
cd apps/web; npm test; npm run typecheck; npm run build
```

PostgreSQL ở cổng 5432, Redis ở cổng 6380 (tránh trùng Redis của dự án khác).
