# Backend Plan for the React App (owners B1 and B2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Two tracks that two people can work on in parallel. **Every task below is one GitHub issue**
(title = the task title; the task's steps are the issue's acceptance cases). Track B1 is the API,
track B2 the green areas from the data pipeline plus the deploy. Overview and timeline:
[`docs/frontend-plan.md`](../../frontend-plan.md); the frontend counterpart:
[`2026-10-28-frontend-plan.md`](2026-10-28-frontend-plan.md).

| Issue | Track | Task | Needs | The frontend waits for it in |
|---|---|---|---|---|
| B1-1 | B1 | Trees per tile `/api/trees/{x}/{y}` | – | F1-5 green zones |
| B1-2 | B1 | Directions in German or English | – | F2-5 directions |
| B1-3 | B1 | Route cache for the time slider | – | F1-6 time slider (works without, only slower) |
| B1-4 | B1 | Support for the frontend (ongoing) | – | – |
| B1-5 | B1 | Important places of Heilbronn `/api/places` | – | F2-3 planner (quick choices), F1-5 map labels |
| B1-6 | B1 | Weather forecast `/api/weather` (extra, after B1-1 to B1-5) | – | F2-6 weather line |
| B1-7 | B1 | Air quality (PM2.5) per tile `/api/air/{x}/{y}` (extra) | – | F1-7 air quality layer |
| B2-1 | B2 | Extract the green areas | – | B2-3 |
| B2-2 | B2 | Green areas in the committed sample | B2-1 | – |
| B2-3 | B2 | Green areas per tile `/api/green/{x}/{y}` | B2-1, B1-1 merged | F1-5 green zones |
| B2-4 | B2 | Deploy with the full data (#6), evaluation for the pitch | ATRAI licence answer | demo checklist |

**Shared file:** both tracks touch `backend/app/shade.py` and ADR 0002. B1-1 merges first; B2-3
merges `dev` in before its PR.

## Track B1: API

**Goal:** Give the React app what the existing API lacks: trees per map tile, English turn-by-turn instructions, and instant repeated route requests for the time slider.

**Architecture:** Three small additions to the FastAPI backend, each following an existing pattern: `/api/trees/{x}/{y}` copies the tile pattern of `/api/buildings` (#15), the directions language becomes a cache-key part like `mode` (#16), and `/api/route` gets an in-memory LRU cache like the directions cache.

**Tech Stack:** Python 3.13, FastAPI, numpy, shapely, pytest (uv). Commands from `AGENTS.md` §2.

**Spec:** [`docs/frontend-plan.md`](../../frontend-plan.md) (track B1) and [ADR 0002](../../decisions/0002-live-shade-and-api.md).

### Global Constraints

- Tile grid as `/api/shadows`: `x = floor(lon / 0.006)`, `y = floor(lat / 0.004)`; path params use the existing `TileX`/`TileY` bounds in `backend/app/main.py`.
- An empty tile returns `{"type":"FeatureCollection","features":[]}`, never 404; no live data returns 503 (`_data()`).
- Tile responses are text GeoJSON with `media_type="application/geo+json"`, built once, cached per tile (`lru_cache(maxsize=4096)`), cleared in `shade.reset()`.
- Tests never call the network (`AGENTS.md` §3); they use the `live_data` fixture from `backend/tests/conftest.py`.
- Every API change updates ADR 0002's API block in the same PR.
- No new dependency.
- Branch per task from `origin/dev`: `<name>/<issue>-<slug>`; PR to `dev`.

### Review Focus

- A tile far outside Heilbronn (no trees): expect an empty FeatureCollection, not an error → B1-1 test `test_tile_without_trees_is_empty`.
- Two concurrent first requests to `/api/trees` must build the layer once: covered by reusing `_once` → B1-1 relies on `_layers`-style `@_once`.
- `language=fr` or any other value: expect 422, no Valhalla call → B1-2 test `test_unknown_language_is_422`.
- The route cache must not return a route for different weights or mode: expect a new computation → B1-3 test `test_cache_key_includes_every_parameter`.
- A failed route (422/404) must not be cached forever: expect the next call to compute again → B1-3 test `test_errors_are_not_cached`.

---

### B1-1: Trees per tile `/api/trees/{x}/{y}`

**Files:**

- Modify: `backend/app/shade.py` (new `_tree_layer()`, `trees_tile()`, `reset()`)
- Modify: `backend/app/main.py` (new endpoint after `danger`)
- Modify: `docs/decisions/0002-live-shade-and-api.md` (API block)
- Test: `backend/tests/test_tiles.py`

**Interfaces:**

- Consumes: `shade.get_data().sources.trees` (points, EPSG:25832), `.crown_d`, `.tree_h`; `geom_to_lonlat`, `_collection`, `_feature`, `_once`, `TILE_LON`, `TILE_LAT`.
- Produces: `GET /api/trees/{x}/{y}` → FeatureCollection of Points, properties `{"crown_d": float (m, 1 decimal), "height": float (m, 1 decimal)}`; `shade.trees_tile(x: int, y: int) -> str`.

- [ ] **Step 1: Write the failing tests** in `backend/tests/test_tiles.py`

```python
@pytest.mark.usefixtures("live_data")
def test_trees_tile_has_crown_and_height():
    # add one tree to the bundle at node 1 (crown 8 m, height 12 m), then:
    x, y = tile_of(*lonlat(1))
    d = client.get(f"/api/trees/{x}/{y}").json()
    assert d["type"] == "FeatureCollection"
    f = d["features"][0]
    assert f["geometry"]["type"] == "Point"
    assert f["properties"] == {"crown_d": 8.0, "height": 12.0}

@pytest.mark.usefixtures("live_data")
def test_tile_without_trees_is_empty():
    assert client.get("/api/trees/0/0").json() == EMPTY

def test_trees_without_data_is_503(no_full_data, monkeypatch): ...  # same as the buildings 503 test
```

Write the tree into `trees.parquet` the way `lod2_data` writes faces (a fixture `tree_data(live_data)`), then `shade.reset()`.

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && uv run pytest tests/test_tiles.py -k trees -v`
Expected: FAIL with 404 for `/api/trees/...`

- [ ] **Step 3: Implement `trees_tile(x, y) -> str` in `shade.py`**

A `@_once def _tree_layer()` groups the trees by tile of their lon/lat point (same `np.floor(... / TILE_LON)` as `_layers`), with geometry as `shapely.to_geojson`, rounded to 1e-6 and properties rounded to 1 decimal. `@lru_cache(maxsize=4096) def trees_tile(x, y)` returns `_collection(...)` of that tile's features; add both to `reset()`. Endpoint in `main.py`: `def trees(x: TileX, y: TileY) -> Response`, docstring "Trees (tree register + OSM) in grid tile (x, y) of /api/shadows: crown_d, height in m.", calls `_data()` first.

- [ ] **Step 4: Run the tests and lint**

Run: `cd backend && uv run pytest -q && uv run ruff check . && uv run ruff format --check .`
Expected: all pass

- [ ] **Step 5: Update ADR 0002** with `GET /api/trees/{x}/{y} → FeatureCollection (Point; crown_d, height in m), cached per tile`.

- [ ] **Step 6: Commit** `feat: trees per tile for the map`

---

### B1-2: Directions in German or English

**Files:**

- Modify: `backend/app/directions.py` (`instructions`, `trace`, cache key)
- Modify: `backend/app/main.py` (`DirectionsRequest`)
- Modify: `docs/decisions/0002-live-shade-and-api.md`
- Test: `backend/tests/test_directions.py`

**Interfaces:**

- Produces: `POST /api/directions` body gains `"language": "de" | "en"` (default `"de"`); Valhalla gets `directions_options.language` `"de-DE"` or `"en-US"`; `directions.instructions(coords, mode="bike", language="de")`.

- [ ] **Step 1: Write the failing tests**

```python
def test_english_instructions_ask_valhalla_in_english(valhalla):
    assert post(language="en").status_code == 200
    assert json.loads(valhalla[0].content)["directions_options"]["language"] == "en-US"

def test_language_is_part_of_the_cache_key(valhalla):
    post(language="de"); post(language="en")
    assert len(valhalla) == 2

def test_unknown_language_is_422(valhalla):
    assert post(language="fr").status_code == 422 and valhalla == []
```

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && uv run pytest tests/test_directions.py -v`
Expected: the three new tests FAIL

- [ ] **Step 3: Implement**: `LANGUAGES = {"de": "de-DE", "en": "en-US"}` in `directions.py`; the cache key becomes `(sha256, mode, language)`; `DirectionsRequest.language: Literal["de", "en"] = "de"`.

- [ ] **Step 4: Run all backend tests and lint** (as B1-1 Step 4). Expected: all pass.

- [ ] **Step 5: Update ADR 0002** (`language: de|en`) and **commit** `feat: directions in German or English`

---

### B1-3: Route cache for the time slider

**Files:**

- Modify: `backend/app/main.py` (`route` endpoint) or `backend/app/routing.py` (wrapper)
- Test: `backend/tests/test_route.py`

**Interfaces:**

- Consumes: `routing.route(data, a, b, when, season, weights, mode)` as called in `main.route`.
- Produces: identical responses; a repeated request with the same `(from, to, time, season, mode, w_heat, w_danger, w_pm, w_rough)` returns from memory. `ROUTE_CACHE_SIZE = 512`.

- [ ] **Step 1: Write the failing tests**

```python
@pytest.mark.usefixtures("live_data")
def test_same_route_is_computed_once(monkeypatch):
    calls = count_calls(monkeypatch, routing, "route")
    get_route(); get_route()
    assert calls == [1]  # one computation

@pytest.mark.usefixtures("live_data")
def test_cache_key_includes_every_parameter(monkeypatch):
    calls = count_calls(monkeypatch, routing, "route")
    get_route(); get_route(w_heat=2); get_route(season="winter"); get_route("2026-07-15T15:15")
    assert len(calls) == 4

@pytest.mark.usefixtures("live_data")
def test_errors_are_not_cached(monkeypatch): ...  # a RoutingError twice → routing.route called twice
```

`count_calls` wraps the function with a counter via `monkeypatch.setattr`.

- [ ] **Step 2: Run to verify they fail**

Run: `cd backend && uv run pytest tests/test_route.py -v` → Expected: the new tests FAIL

- [ ] **Step 3: Implement** a `functools.lru_cache(maxsize=ROUTE_CACHE_SIZE)` function keyed on the rounded inputs (coordinates to 6 decimals, the normalised `when`, season, mode, the four weights); exceptions are not cached by `lru_cache`, so errors recompute. Clear it in `shade.reset()` or a test fixture, because a new data source invalidates routes.

- [ ] **Step 4: Measure** with the full data: `curl -w "%{time_total}"` the demo route twice at the same time. Expected: second call under 0.1 s (first about 2 s).

- [ ] **Step 5: Run all tests and lint, commit** `perf: cache routes so the time slider can revisit times instantly`

---

### B1-4: Support for the frontend (ongoing)

No code plan. B1 answers API questions in the frontend PRs, keeps ADR 0002 current, and reviews backend parts of other PRs.

---

### B1-5: Important places of Heilbronn `/api/places`

Quick choices for start and destination ("Hauptbahnhof", "Rathaus", "Hochschule") and labels on
the map, so the demo and new users do not have to type addresses.

**Files:**

- Create: `backend/app/places.json` (curated list, committed), `backend/app/places.py`
- Modify: `backend/app/main.py` (endpoint), `docs/decisions/0002-live-shade-and-api.md`, `data/README.md` (source of the coordinates: OSM via Nominatim, ODbL)
- Test: `backend/tests/test_places.py`

**Interfaces:**

- Produces: `GET /api/places?category=…` (optional filter) → `[{id: str, name: {de: str, en: str}, category: "transport" | "city" | "education" | "park" | "culture" | "event", lon: float, lat: float}]`, sorted by category, then name; `places.load() -> list[dict]` (cached).

**The list** (names fixed here; coordinates are looked up once, not guessed: run each name
through `/api/geocode` on a dev machine with network, check the hit on the map, and write the
coordinates into `places.json`; tests never call the network):

| id | Name (de) | Name (en) | category |
|---|---|---|---|
| `hbf` | Hauptbahnhof | Main station | transport |
| `harmonie` | Harmonie | Harmonie concert hall | culture |
| `rathaus` | Rathaus | Town hall | city |
| `marktplatz` | Marktplatz | Market square | city |
| `kilianskirche` | Kilianskirche | St. Kilian's Church | culture |
| `hochschule-sontheim` | Hochschule Heilbronn, Campus Sontheim | Heilbronn University, Sontheim campus | education |
| `bildungscampus` | Bildungscampus | Education campus | education |
| `experimenta` | experimenta | experimenta science centre | culture |
| `pfuehlpark` | Pfühlpark | Pfühlpark | park |
| `neckarbogen` | Neckarbogen (Bundesgartenschau-Gelände) | Neckarbogen (former garden show) | park |
| `theresienwiese` | Theresienwiese | Theresienwiese | event |
| `wertwiesenpark` | Wertwiesenpark | Wertwiesenpark | park |
| `openspace` | Hackathon venue (team to confirm the exact place called "OpenSpace") | Hackathon venue | event |

The team may add places; keep it to about 15, all inside the city (`geocode.VIEWBOX`).

- [ ] **Step 1: Write the failing tests**

```python
def test_places_have_both_languages_and_lie_in_heilbronn():
    ps = client.get("/api/places").json()
    assert {"hbf", "rathaus", "hochschule-sontheim", "pfuehlpark"} <= {p["id"] for p in ps}
    for p in ps:
        assert p["name"]["de"] and p["name"]["en"]
        assert 9.08 <= p["lon"] <= 9.33 and 49.06 <= p["lat"] <= 49.23

def test_category_filter():
    assert {p["category"] for p in client.get("/api/places?category=park").json()} == {"park"}

def test_unknown_category_is_422():
    assert client.get("/api/places?category=zoo").status_code == 422

def test_ids_are_unique(): ...
```

- [ ] **Step 2: Run to verify they fail**: `cd backend && uv run pytest tests/test_places.py -v` → FAIL (404)
- [ ] **Step 3: Look up the coordinates** as described above and write `places.json`.
- [ ] **Step 4: Implement** `places.load()` (reads the JSON once, `lru_cache`) and the endpoint with `category: Literal[...] | None = None`.
- [ ] **Step 5: Check the demo route**: `/api/route` from `hbf` to `pfuehlpark` gives a route for walk and bike (every place must lie within 300 m of the networks, or the planner shows an error when picked).
- [ ] **Step 6: Run all backend tests and lint; update ADR 0002 and `data/README.md`; commit** `feat: important places of Heilbronn for quick start and destination`

---

### B1-6: Weather forecast `/api/weather` (extra)

When it is cloudy or raining, shade matters less, and people want to know before they leave.
**Extra:** start only when B1-1 to B1-5 are merged.

**Source:** [Open-Meteo](https://open-meteo.com/) forecast API, no key, licence CC BY 4.0
(attribution "Wetterdaten: Open-Meteo.com" on the map and in `data/README.md`). One request per
hour for Heilbronn is enough: the city is small, so one point (Marktplatz, 49.1417, 9.2193)
stands for all routes.

**Files:**

- Create: `backend/app/weather.py`
- Modify: `backend/app/main.py`, `docs/decisions/0002-live-shade-and-api.md`, `data/README.md`
- Test: `backend/tests/test_weather.py` (with a recorded Open-Meteo answer in `backend/tests/data/open_meteo.json`, like the Valhalla test)

**Interfaces:**

- Produces: `GET /api/weather?time=YYYY-MM-DDTHH:MM` → `{time, cloud_cover: int (%), precipitation_mm: float, precipitation_probability: int (%), rain_from: str | null, source: "Open-Meteo.com"}`, where `rain_from` is the first hour from the requested time with probability ≥ 50 % within the next 6 h; times in Europe/Berlin; outside the forecast range (more than 7 days ahead or in the past) → 404 "no forecast for this time"; Open-Meteo down or slow (5 s) → 502.
- Upstream call: `https://api.open-meteo.com/v1/forecast?latitude=49.1417&longitude=9.2193&hourly=cloud_cover,precipitation,precipitation_probability&timezone=Europe%2FBerlin&forecast_days=7`, cached for 30 minutes (one forecast answers every time slot).

- [ ] **Step 1: Write the failing tests**: the recorded answer gives the right values for one hour; `rain_from` is the first hour ≥ 50 % within 6 h, else null; a time 10 days ahead is 404; a timeout is 502 and not cached; two calls within 30 min hit Open-Meteo once.
- [ ] **Step 2: Run to verify they fail**
- [ ] **Step 3: Implement** in the style of `directions.py` (httpx client, timeout, cache, identifying User-Agent).
- [ ] **Step 4: Run all tests and lint; update ADR 0002 and `data/README.md` (source, licence, attribution); commit** `feat: weather forecast for the chosen time`

---

### B1-7: Air quality (PM2.5) per tile `/api/air/{x}/{y}` (extra)

The sensor bikes (ATRAI) also measure fine dust (PM2.5). The pipeline already turns it into
`crit_pm` per bike street (percentile rank among measured streets, 0 = cleanest, 1 = most dust)
and routing uses it (`w_pm`), but the map does not show it. On the full data, 4,792 of 34,982 bike
streets are measured; unmeasured streets get the neutral 0.5 and must not be drawn.
**Extra:** start only when B1-1 to B1-5 are merged. Same licence question as the danger layer
(ATRAI, `IDEA.md`).

**Files:**

- Modify: `pipeline/shademap/export_live.py` (two new columns in `bike_edges.parquet`), `pipeline/tests/test_live.py`
- Modify: `backend/app/shade.py` (`air_tile()`, `reset()`), `backend/app/main.py` (endpoint)
- Modify: `docs/decisions/0001-data-contract.md` (new columns), `docs/decisions/0002-live-shade-and-api.md`
- Test: `backend/tests/test_tiles.py`

**Interfaces:**

- Pipeline: `bike_edges.parquet` gains `has_pm: bool` (≥ 3 readings, the rule in `atrai.py`) and `pm25: float` (median µg/m³, NaN when not measured), taken from the `atrai_pm25` / `atrai_pm25_n` columns `atrai.py` already computes.
- Produces: `GET /api/air/{x}/{y}` → FeatureCollection of the measured bike streets clipped to the tile, properties `{"pm_rank": float (0..1, 2 decimals), "pm25": float (µg/m³, 1 decimal)}`; `shade.air_tile(x: int, y: int) -> str`. Older live data without `has_pm` → empty tiles, not an error.

- [ ] **Step 1: Write the failing tests**: pipeline: `export_live` output has `has_pm` and `pm25`, and `pm25` is NaN exactly where `has_pm` is False; backend: a measured edge in the test bundle shows in its tile with both properties; an unmeasured edge does not; a bundle without the new columns gives `EMPTY`.
- [ ] **Step 2: Run to verify they fail** (`cd pipeline && uv run pytest tests/test_live.py -v`, `cd backend && uv run pytest tests/test_tiles.py -k air -v`)
- [ ] **Step 3: Implement** the export columns, then `air_tile` in the pattern of `danger_tile`; endpoint docstring "Fine dust (PM2.5) measured by the ATRAI sensor bikes in grid tile (x, y) of /api/shadows: rank among measured streets and median µg/m³."
- [ ] **Step 4: Re-export on the full data** (`cd pipeline && uv run python -m shademap.export_live`) and check the count of measured streets is about 4,800.
- [ ] **Step 5: Run all tests and lint; update ADR 0001 and 0002; commit** `feat: fine dust (PM2.5) per tile for an air quality layer`

---

## Track B2: Green areas and deploy

**Goal:** Parks, meadows, woods and gardens of Heilbronn as polygons per map tile (`/api/green/{x}/{y}`), so the React map can colour the city's green.

**Architecture:** A new pipeline step reads the OSM extract that `make data` already downloads, keeps the green areas inside the city boundary and writes `data/processed/live/green.parquet`; `export_sample` clips it into the committed sample; the backend loads it as an optional live file (like the walk files) and serves it per tile like `/api/buildings`.

**Tech Stack:** Python 3.12 pipeline (osmium, geopandas, shapely, uv), Python 3.13 backend (FastAPI), pytest.

**Spec:** [`docs/frontend-plan.md`](../../frontend-plan.md) (track B2); data contract [ADR 0001](../../decisions/0001-data-contract.md), API [ADR 0002](../../decisions/0002-live-shade-and-api.md).

### Global Constraints

- Source: the existing OSM extract `C.PBF_PATH` (`pipeline/shademap/config.py`); no new download, no new dependency. Licence: ODbL, already credited in `data/README.md`.
- Kinds and OSM tags (exact):
  - `park`: `leisure=park`, `leisure=garden`, `landuse=recreation_ground`
  - `meadow`: `landuse=grass`, `landuse=meadow`, `landuse=village_green`, `natural=grassland`
  - `wood`: `landuse=forest`, `natural=wood`
  - `garden`: `landuse=allotments`, `landuse=cemetery`
- Only (multi)polygons with area ≥ 200 m², clipped to the city boundary (`download.boundary()`).
- Live file `green.parquet`: columns `geometry` (WKB, EPSG:25832, like the other live files) and `kind` (str).
- The file is optional for the backend: without it `/api/green` returns empty tiles, and everything else works (same rule as the walk files).
- Sample files stay under 1 MB (`MAX_BYTES` in `export_sample.py`).
- Tests never call the network. Commands from `AGENTS.md` §2. Branch from `origin/dev`, PR to `dev`.
- Coordinate with B1: both touch `backend/app/shade.py`; B1-1 (trees) merges first, B2 then merges `dev` in.

### Review Focus

- A park that is a multipolygon relation with holes (a pond inside): expect the hole to stay a hole → B2-1 test `test_multipolygon_keeps_holes`.
- An area tagged both `leisure=park` and `landuse=grass`: expect one feature of kind `park` (first match wins in the order above) → B2-1 test `test_first_kind_wins`.
- A park crossing a tile border: expect it in every tile it touches, clipped to the tile, so the map has no gaps → B2-3 test `test_green_is_clipped_per_tile`.
- Old live data without `green.parquet`: expect empty tiles, not 503 → B2-3 test `test_missing_green_file_gives_empty_tiles`.
- Tiny or broken geometries from OSM: expect them dropped (area < 200 m², invalid made valid) → B2-1 test `test_small_and_invalid_areas`.

---

### B2-1: Extract the green areas

**Files:**

- Create: `pipeline/shademap/green.py`
- Modify: `pipeline/shademap/export_live.py` (write `green.parquet`; docstring list)
- Test: `pipeline/tests/test_green.py`

**Interfaces:**

- Produces: `green.kind_of(tags: Mapping[str, str]) -> str | None`; `green.areas(pbf: Path, boundary: shapely.Polygon) -> gpd.GeoDataFrame` (columns `kind`, `geometry` in EPSG:25832); `data/processed/live/green.parquet`.

- [ ] **Step 1: Write the failing tests**

```python
@pytest.mark.parametrize("tags,kind", [
    ({"leisure": "park"}, "park"), ({"landuse": "grass"}, "meadow"),
    ({"natural": "wood"}, "wood"), ({"landuse": "allotments"}, "garden"),
    ({"landuse": "residential"}, None),
])
def test_kind_of(tags, kind):
    assert green.kind_of(tags) == kind

def test_first_kind_wins():
    assert green.kind_of({"leisure": "park", "landuse": "grass"}) == "park"
```

For `areas`, write a tiny `.osm` XML file in `tmp_path` (a park way, a multipolygon relation with an inner ring, a 10 m² meadow, a self-intersecting wood) and assert: three kinds present, the hole kept (`interiors` non-empty), the 10 m² area dropped, every geometry valid.

- [ ] **Step 2: Run to verify they fail**

Run: `cd pipeline && uv run pytest tests/test_green.py -v` → Expected: FAIL, module `green` missing

- [ ] **Step 3: Implement**: `kind_of` checks the tag table in the constraint order. `areas` uses `osmium.FileProcessor(pbf).with_areas()` to get assembled areas, `osmium.geom.WKBFactory` for geometry, keeps those with a kind, transforms to EPSG:25832, `shapely.make_valid`, clips to `boundary`, drops < 200 m².

- [ ] **Step 4: Run tests and lint**: `cd pipeline && uv run pytest -q && uv run ruff check .` → all pass

- [ ] **Step 5: Wire into `export_live.main`**: `_write(pd.DataFrame({"geometry": shapely.to_wkb(g.geometry.values), "kind": g.kind}), live / "green.parquet")`; add the file to the docstring list.

- [ ] **Step 6: Run on the full data**: `cd pipeline && uv run python -m shademap.export_live` → Expected: a `green.parquet` line with a few thousand rows; open it in a notebook or `geopandas` plot and check Pfühlpark and the Neckar meadows are there.

- [ ] **Step 7: Commit** `feat: green areas (parks, meadows, woods) from OSM for the map`

---

### B2-2: Green areas in the committed sample

**Files:**

- Modify: `pipeline/shademap/export_sample.py` (clip `green.parquet` like the other live files)
- Create: `data/sample/live/green.parquet` (generated, < 1 MB)
- Test: `pipeline/tests/test_sample.py`

- [ ] **Step 1: Write the failing test** `test_sample_has_green_areas`: `data/sample/live/green.parquet` exists, has ≥ 1 row, kinds ⊆ {park, meadow, wood, garden}, size < `MAX_BYTES`.
- [ ] **Step 2: Run to verify it fails** (`cd pipeline && uv run pytest tests/test_sample.py -v`)
- [ ] **Step 3: Implement** the clip in `export_sample` (same box as the other live files), run `uv run python -m shademap.export_sample`, and commit only `green.parquet` (leave the other sample files unchanged, as #17 did).
- [ ] **Step 4: Run tests and lint**, **commit** `feat: green areas in the sample bundle`

---

### B2-3: Green areas per tile `/api/green/{x}/{y}`

**Files:**

- Modify: `backend/app/shade.py` (optional file `green`, `green_tile()`, `reset()`)
- Modify: `backend/app/main.py` (endpoint)
- Modify: `docs/decisions/0002-live-shade-and-api.md`, `docs/decisions/0001-data-contract.md` (new live file)
- Test: `backend/tests/test_tiles.py`

**Interfaces:**

- Consumes: `green.parquet` as written in B2-1.
- Produces: `GET /api/green/{x}/{y}` → FeatureCollection of (Multi)Polygons clipped to the tile, properties `{"kind": "park" | "meadow" | "wood" | "garden"}`; `shade.green_tile(x: int, y: int) -> str`. `LiveData` gains `green: tuple[np.ndarray, np.ndarray] | None` (lon/lat geometries, kinds).

- [ ] **Step 1: Write the failing tests**: `test_green_tile_has_kind` (a park polygon in the bundle → its tile returns it with `{"kind": "park"}`), `test_green_is_clipped_per_tile` (a park across two tiles appears in both, each part inside its tile box), `test_missing_green_file_gives_empty_tiles` (no `green.parquet` → `EMPTY`, status 200).
- [ ] **Step 2: Run to verify they fail** (`cd backend && uv run pytest tests/test_tiles.py -k green -v`)
- [ ] **Step 3: Implement**: load `green.parquet` if present (like `WALK_FILES`), convert to lon/lat once, an `STRtree` in a `@_once` helper, `@lru_cache(maxsize=4096) green_tile` with `shapely.intersection` per tile (pattern of `danger_tile`); endpoint docstring "Green areas (OSM: parks, meadows, woods, gardens) in grid tile (x, y) of /api/shadows."
- [ ] **Step 4: Run all backend tests and lint** → all pass
- [ ] **Step 5: Update ADR 0002 and ADR 0001; commit** `feat: green areas per tile for the map`

---

### B2-4: Deploy with the full data (#6) and evaluation

Not planned here: #6 has its own acceptance cases; the evaluation is a table for the pitch. Start #6 once the ATRAI licence question is answered (`IDEA.md`, assumptions).
