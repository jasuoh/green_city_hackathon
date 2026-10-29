import os
from contextlib import asynccontextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Annotated, Literal

from anyio import to_thread
from fastapi import FastAPI, Query, Response
from fastapi import HTTPException as ApiError
from fastapi import Path as PathParam
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException

from . import directions, geocode, places, radar, routing, shade, weather


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # requests computing at once (default 40); every one holds its shade geometry in memory, so the
    # Render free plan (512 MB, render.yaml) allows fewer
    if os.environ.get("WORKER_THREADS"):
        limiter = to_thread.current_default_thread_limiter()
        limiter.total_tokens = int(os.environ["WORKER_THREADS"])
    yield


app = FastAPI(docs_url="/api/docs", openapi_url="/api/openapi.json", lifespan=lifespan)
REPO = Path(__file__).resolve().parents[2]
# GeoJSON tiles shrink to about a fifth: matters on a phone connection
app.add_middleware(GZipMiddleware, minimum_size=1000)


@app.get("/api/health")
def health() -> dict[str, str]:
    """`data`: which shade data the API uses ("full", "demo", "sample" or "missing")."""
    return {"status": "ok", "data": shade.source()[0]}


# Grid tiles of /api/shadows that lie on the earth (lon -180..180, lat -90..90)
TileX = Annotated[int, PathParam(ge=-30000, lt=30000)]
TileY = Annotated[int, PathParam(ge=-22500, lt=22500)]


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
    mode: Literal["bike", "walk"] = "bike",
    w_heat: float = Query(1.0, ge=0, le=5),
    w_danger: float = Query(1.5, ge=0, le=5),
    w_pm: float = Query(0.5, ge=0, le=5),
    w_rough: float = Query(0.5, ge=0, le=5),
    rain: bool = False,
) -> dict:
    """Fastest and cool & safe route by bike or on foot; shade is computed for the route area at `time`.

    Walking has no danger data: `danger` and `measured_share` are null and only `w_heat` counts.
    `rain`: the cool route looks for cover overhead (tree crowns, passages) instead of shade, and
    `shade` in the answer is that cover.
    Answers are cached per request, so revisiting a time on the slider is instant.
    """
    a, b, when = _lonlat(frm, "from"), _lonlat(to, "to"), _time(time)
    _data()
    try:
        return routing.cached_route(
            a,
            b,
            when,
            season,
            routing.Weights(w_heat, w_danger, w_pm, w_rough),
            mode,
            rain,
        )
    except shade.DataMissing as ex:
        raise ApiError(503, str(ex)) from None
    except routing.RoutingError as ex:
        status = 404 if isinstance(ex, routing.NoConnection) else 422
        raise ApiError(status, str(ex)) from None


@app.get("/api/shadows/{x}/{y}")
def shadows(x: TileX, y: TileY, time: str) -> Response:
    """Shadow in grid tile (x, y) = (floor(lon / 0.006), floor(lat / 0.004)) at local `time`."""
    when = _time(time)
    _data()
    return Response(shade.shadow_tile(x, y, when), media_type="application/geo+json")


@app.get("/api/buildings/{x}/{y}")
def buildings(x: TileX, y: TileY) -> Response:
    """Buildings whose centre lies in grid tile (x, y) of /api/shadows: height, min_height in m."""
    _data()
    return Response(shade.buildings_tile(x, y), media_type="application/geo+json")


@app.get("/api/danger/{x}/{y}")
def danger(x: TileX, y: TileY) -> Response:
    """ATRAI danger spots (crit_danger >= 0.5) in grid tile (x, y) of /api/shadows, clipped to it."""
    _data()
    return Response(shade.danger_tile(x, y), media_type="application/geo+json")


@app.get("/api/trees/{x}/{y}")
def trees(x: TileX, y: TileY) -> Response:
    """Trees (tree register + OSM) in grid tile (x, y) of /api/shadows: crown_d, height in m."""
    _data()
    return Response(shade.trees_tile(x, y), media_type="application/geo+json")


@app.get("/api/air/{x}/{y}")
def air(x: TileX, y: TileY) -> Response:
    """Fine dust (PM2.5) measured by the ATRAI sensor bikes in grid tile (x, y) of /api/shadows:
    rank among measured streets and median µg/m³."""
    _data()
    return Response(shade.air_tile(x, y), media_type="application/geo+json")


@app.get("/api/green")
def green_city() -> Response:
    """All green areas and water (OSM) of the city in one piece, for the map at every zoom."""
    _data()
    return Response(shade.green_all(), media_type="application/geo+json")


@app.get("/api/green/{x}/{y}")
def green(x: TileX, y: TileY) -> Response:
    """Green areas and water (OSM: parks, meadows, woods, gardens, water) in grid tile (x, y) of /api/shadows."""
    _data()
    return Response(shade.green_tile(x, y), media_type="application/geo+json")


@app.get("/api/geocode")
def search(q: str, lang: Literal["de", "en"] = "de") -> list[dict]:
    """Places in Heilbronn for an address or place name (Nominatim, © OpenStreetMap contributors).

    The important places (/api/places) are found by their names and short names ("42
    heilbronn", "hbf") without asking Nominatim; their label is in `lang`.
    """
    query = geocode.normalise(q)
    if not query:
        raise ApiError(422, "q is empty")
    if len(query) > geocode.MAX_QUERY:
        raise ApiError(422, f"q is longer than {geocode.MAX_QUERY} characters")
    if known := places.find(query, lang):
        return known
    try:
        return geocode.search(query)
    except geocode.GeocodeError as ex:
        raise ApiError(502, str(ex)) from None


@app.get("/api/weather")
def weather_day(
    day: Annotated[
        date, Query(alias="date", description="local date, e.g. 2026-10-28")
    ],
) -> dict:
    """Hourly weather for one day in Heilbronn: temperature, clouds, rain, sunshine, wind.

    Past hours are measured, later hours forecast. Datenbasis: Deutscher Wetterdienst
    (via Bright Sky). 404 if there is no data for the day, 502 if Bright Sky is down or slow.
    """
    try:
        return weather.day(day.isoformat())
    except weather.NoWeather as ex:
        raise ApiError(404, str(ex)) from None
    except weather.WeatherError as ex:
        raise ApiError(502, str(ex)) from None


@app.get("/api/radar")
def rain_radar(demo: bool = False) -> dict:
    """Rain radar for Heilbronn: 1 km grid in mm/h every 5 minutes, about an hour back and two
    hours ahead, with the grid's corners (lon, lat: top left, top right, bottom right, bottom left).
    `demo=1` returns a made-up rain front for showing the feature on a dry day. Datenbasis:
    Deutscher Wetterdienst (via Bright Sky). 502 if Bright Sky is down or slow.
    """
    if demo:
        return radar.demo_frames()
    try:
        return radar.frames()
    except radar.RadarError as ex:
        raise ApiError(502, str(ex)) from None


@app.get("/api/places")
def important_places(
    category: Literal[*places.CATEGORIES] | None = None,
) -> list[dict]:
    """Important places of Heilbronn (station, town hall, university, parks …) for quick
    start and destination; names in German and English (© OpenStreetMap contributors)."""
    return places.listing(category)


# Stadtkreis Heilbronn, the view box of the address search
_W, _N, _E, _S = (float(v) for v in geocode.VIEWBOX.split(","))


class DirectionsRequest(BaseModel):
    coords: list[tuple[float, float]] = Field(
        min_length=2, max_length=5000, description="route as [[lon, lat], …]"
    )
    mode: Literal["bike", "walk"] = "bike"
    language: Literal["de", "en"] = "de"


@app.post("/api/directions")
def turn_by_turn(req: DirectionsRequest) -> dict:
    """German or English turn-by-turn instructions for a route (Valhalla, © OSM contributors).

    Cached per route shape, mode and language; 502 if Valhalla is slow or down.
    """
    # Checked here, not in the model: a 422 from pydantic echoes the input, and NaN in it
    # cannot be encoded as JSON. Comparisons with NaN are False, so NaN is rejected too.
    if not all(_W <= lon <= _E and _S <= lat <= _N for lon, lat in req.coords):
        raise ApiError(422, "coords must be [lon, lat] points in Heilbronn")
    try:
        return {
            "maneuvers": directions.instructions(req.coords, req.mode, req.language),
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
