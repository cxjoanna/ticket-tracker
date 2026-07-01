import os

from fastapi import FastAPI
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import get_settings
from .routers import auth, epics, teams, tickets

settings = get_settings()

app = FastAPI(title="Ticket Tracker API", version="1.0.0")

app.include_router(auth.router)
app.include_router(teams.router)
app.include_router(epics.router)
app.include_router(tickets.router)


@app.get("/api/health", tags=["meta"])
def health():
    return {"status": "ok"}


class SPAStaticFiles(StaticFiles):
    """Serve the compiled SPA, falling back to index.html for client-side routes."""

    async def get_response(self, path: str, scope):
        try:
            return await super().get_response(path, scope)
        except StarletteHTTPException as exc:
            if exc.status_code == 404:
                return await super().get_response("index.html", scope)
            raise


_static_dir = settings.static_dir
if os.path.isdir(_static_dir):
    # Mounted last so API routes above take precedence.
    app.mount("/", SPAStaticFiles(directory=_static_dir, html=True), name="spa")
else:  # pragma: no cover - only when running the API without a built frontend

    @app.get("/")
    def _no_spa():
        return JSONResponse(
            {"message": "API is running. Build the frontend to serve the SPA.", "docs": "/docs"}
        )
