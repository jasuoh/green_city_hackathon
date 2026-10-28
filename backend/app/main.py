import os
from datetime import datetime
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Query
from fastapi import HTTPException as ApiError
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException

from . import directions, geocode, routing, shade

app = FastAPI(docs_url="/api/docs", openapi_url="/api/openapi.json")
REPO = Path(__file__).resolve().parents[2]


@app.get("/api/health")
def health() -> dict[str, str]:
    """`data`: which shade data the API uses ("full", "sample" or "missing")."""
    return {"status": "ok", "data": shade.source()[0]}


def _lonlat(value: str, name: str) -> tuple[float, float]:
    try:
        lon, lat = (float(v) for v in value.split(","))
    except ValueError:
        raise ApiError(422, f"{name} must be 'lon,lat'") from None
    return lon, lat


def _time(value: str) -> str:
    """Local time (Europe/Berlin) as YYYY-MM-DDTHH:MM."""
    try:
        return datetime.fromisoformat(value).strftime("%Y-%m-%dT%H:%M")
    except ValueError:
        raise ApiError(422, "time must be local time like 2026-07-15T15:00") from None


def _data() -> shade.LiveData:
    try:
        return shade.get_data()
    except shade.DataMissing as ex:
        raise ApiError(503, str(ex)) from None


@app.get("/api/route")
def route(
    frm: str = Query(alias="from", description="start as lon,lat"),
    to: str = Query(description="destination as lon,lat"),
    time: str = Query(description="local time, e.g. 2026-07-15T15:00"),
    season: Literal["summer", "winter"] = "summer",
    w_heat: float = Query(1.0, ge=0, le=5),
    w_danger: float = Query(1.5, ge=0, le=5),
    w_pm: float = Query(0.5, ge=0, le=5),
    w_rough: float = Query(0.5, ge=0, le=5),
) -> dict:
    """Fastest and cool & safe bike route; shade is computed for the route area at `time`."""
    a, b, when = _lonlat(frm, "from"), _lonlat(to, "to"), _time(time)
    try:
        return routing.route(
            _data(),
            a,
            b,
            when,
            season,
            routing.Weights(w_heat, w_danger, w_pm, w_rough),
        )
    except routing.RoutingError as ex:
        status = 404 if "no bike connection" in str(ex) else 422
        raise ApiError(status, str(ex)) from None


@app.get("/api/shadows/{x}/{y}")
def shadows(x: int, y: int, time: str) -> dict:
    """Shadow in grid tile (x, y) = (floor(lon / 0.006), floor(lat / 0.004)) at local `time`."""
    when = _time(time)
    _data()
    return shade.shadow_tile(x, y, when)


@app.get("/api/geocode")
def search(q: str) -> list[dict]:
    """Places in Heilbronn for an address or place name (Nominatim, © OpenStreetMap contributors)."""
    query = geocode.normalise(q)
    if not query:
        raise ApiError(422, "q is empty")
    try:
        return geocode.search(query)
    except geocode.GeocodeError as ex:
        raise ApiError(502, str(ex)) from None


# Stadtkreis Heilbronn, the view box of the address search
_W, _N, _E, _S = (float(v) for v in geocode.VIEWBOX.split(","))


class DirectionsRequest(BaseModel):
    coords: list[tuple[float, float]] = Field(
        min_length=2, max_length=5000, description="route as [[lon, lat], …]"
    )
    mode: Literal["bike", "walk"] = "bike"


@app.post("/api/directions")
def turn_by_turn(req: DirectionsRequest) -> dict:
    """German turn-by-turn instructions for a route (Valhalla, © OpenStreetMap contributors).

    Cached per route shape and mode; 502 if Valhalla is slow or down.
    """
    # Checked here, not in the model: a 422 from pydantic echoes the input, and NaN in it
    # cannot be encoded as JSON. Comparisons with NaN are False, so NaN is rejected too.
    if not all(_W <= lon <= _E and _S <= lat <= _N for lon, lat in req.coords):
        raise ApiError(422, "coords must be [lon, lat] points in Heilbronn")
    try:
        return {
            "maneuvers": directions.instructions(req.coords, req.mode),
            "source": directions.SOURCE,
        }
    except directions.DirectionsError as ex:
        raise ApiError(502, str(ex)) from None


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


# Dev: the prototype and its static data on the same origin as the API (http://localhost:8000/prototype/).
for url, folder in (
    ("/data/web", REPO / "data" / "web"),
    ("/data/sample", REPO / "data" / "sample"),
    ("/prototype", REPO / "prototype"),
):
    if folder.is_dir():
        app.mount(url, StaticFiles(directory=folder, html=True), name=url.strip("/"))

# Production: serve the built frontend from the same origin. Mounted last so /api/* wins.
default_static_dir = Path(__file__).resolve().parents[2] / "frontend" / "dist"
static_dir = Path(os.environ.get("STATIC_DIR", default_static_dir))
if static_dir.is_dir():
    app.mount("/", FrontendFiles(directory=static_dir, html=True), name="frontend")
