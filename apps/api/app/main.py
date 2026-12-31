from fastapi import FastAPI

from app.routers import auth, workspaces

app = FastAPI(
    title="AI Marketing Office API", docs_url="/api/docs", openapi_url="/api/openapi.json"
)
app.include_router(auth.router, prefix="/api")
app.include_router(workspaces.router, prefix="/api")


@app.get("/api/health")
def health():
    return {"status": "ok"}
