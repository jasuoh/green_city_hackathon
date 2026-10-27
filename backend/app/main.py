import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException

app = FastAPI(docs_url="/api/docs", openapi_url="/api/openapi.json")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


class FrontendFiles(StaticFiles):
    """Serve index.html for client-side routes (e.g. /route), as Vite does in dev.

    Missing files (a name with an extension) and unknown /api paths stay 404.
    """

    async def get_response(self, path: str, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as exc:
            client_route = not path.startswith("api") and "." not in Path(path).name
            if exc.status_code != 404 or not client_route:
                raise
            return await super().get_response("index.html", scope)


# Production: serve the built frontend from the same origin. Mounted last so /api/* wins.
default_static_dir = Path(__file__).resolve().parents[2] / "frontend" / "dist"
static_dir = Path(os.environ.get("STATIC_DIR", default_static_dir))
if static_dir.is_dir():
    app.mount("/", FrontendFiles(directory=static_dir, html=True), name="frontend")
