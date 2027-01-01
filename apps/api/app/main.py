from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.core.limit import LimitConcurrency
from app.routers import auth, catalog, community, content, costs, growth, office, workspaces
from app.services.ai import BudgetExceeded

app = FastAPI(
    title="AI Marketing Office API", docs_url="/api/docs", openapi_url="/api/openapi.json"
)
app.add_middleware(LimitConcurrency)
for module in (auth, workspaces, catalog, costs, content, growth, community, office):
    app.include_router(module.router, prefix="/api")


@app.exception_handler(BudgetExceeded)
def budget_exceeded(_: Request, exc: BudgetExceeded):
    return JSONResponse({"detail": str(exc)}, status_code=402)


@app.get("/api/health")
def health():
    return {"status": "ok"}
