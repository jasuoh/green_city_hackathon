# Plan: Cool & Safe Routes Heilbronn

Status 2026-10-27. Green City Hackathon Heilbronn (27–29 Oct 2026, theme: climate adaptation).
This plan is the input for `to-tickets`: every section under "Work packages" is meant to become
one GitHub issue. Issues are the task list; this file only explains the plan and the order.

## In short

**The idea:** in summer, people walking or cycling through Heilbronn get an app that shows
them the way **in the shade**. In winter, the same app finds the **sunny** way. For cyclists it
also avoids streets where cars pass too close.

**What we have:** the data. For every street and path in Heilbronn we know how much of it is
in shade at every hour of a summer day. For the bike network we also attached the ATRAI sensor
bike data to every street: how close cars overtake, danger zones, fine dust, surface roughness
and riding speed, as values 0–1 plus a flag where nothing was measured. A simple test page
shows that routing with this data works.

**What we build next, in this order:**

1. **Set up the repo** (lead): backend and frontend folders, one command to install and start.
2. **Share the data** (data person): one download for everyone instead of running the pipeline.
3. **Backend** (backend person): "give me the shadiest route from A to B at 15:00" as an API.
4. **Frontend** (frontend person): a map on the phone with start, destination, time and the two routes.
5. **Make it nice:** winter mode, turn-by-turn directions, faster maps.
6. **Pitch:** demo route, numbers, slides, backup video.

Steps 3 and 4 run in parallel once the API shape is agreed. The details for each step are in
"Work packages" below.

## Pitch

The coolest **and** safest way through Heilbronn. A walking and cycling router that avoids heat
by following shade from real 3D buildings and street trees, avoids danger spots measured by
sensor bikes, and switches to the sunniest route in winter.

## What already exists

| Piece | Where | Status |
|---|---|---|
| Shade pipeline (walk + bike, 08–20 h, whole city, ~6 min) | [`pipeline/`](../pipeline/README.md) | done, tested (7 unit tests, plausibility checks) |
| Data sources, licences, attribution | [`data/README.md`](../data/README.md) | done; ATRAI licence open |
| Data contract (fields, units, ranges) | [`docs/decisions/0001-data-contract.md`](decisions/0001-data-contract.md) | proposed |
| Data quality report (OSM vs. LoD2, trees) | [`docs/data-report.md`](data-report.md) | done |
| Samples for development and tests | [`data/sample/`](../data/sample/) | done (< 1 MB each) |
| Browser prototype: in-browser Dijkstra, 3D buildings, shadows, ATRAI danger, Valhalla directions | [`prototype/`](../prototype/README.md) | working demo, not the product |

Key numbers for the pitch:

- LoD2 gives measured heights for 60,296 building bodies; OSM has heights for only 21 %.
- Trees: 43,031 from the Baumkataster plus 950 from OSM.
- ATRAI data covers speed on 34 %, roughness on 30 %, PM2.5 on 13 % and danger on 7 % of the bike edges.
- Demo route Hbf → Pfühlpark at 15:00, by bike:

  | Route | Length | Time | Shade | Danger |
  |---|---:|---:|---:|---:|
  | fastest | 3.47 km | 13.4 min | 33 % | 0.51 |
  | cool & safe | 3.34 km | 13.8 min | 44 % | 0.47 |

## Proposal for `IDEA.md` (fill in together, then run `/project-init`)

- **Pitch:** see above. **UI language:** German, English as a second language if time allows.
- **Problem:** on hot days, pedestrians and cyclists in Heilbronn have no way to find a shaded
  route. Cyclists also cannot see where cars pass too close. Today they use Google Maps or
  Komoot, which optimise for time or distance only.
- **Demo journey:**
  1. Open the app on a phone and pick a start and a destination by search or tap.
  2. Choose walk or bike and the time of day.
  3. Compare the fastest route with the cool & safe one: map, shade %, danger, extra minutes.
  4. Move the time slider and watch the shadows and the route change.
  5. Switch to winter mode: the route now looks for sun.
  6. Start navigation and see German turn-by-turn instructions.
- **Success:** the demo route shows clearly more shade, at most 25 % longer, live on a phone.
- **Deliberately later:** arbitrary dates (only 15 July for now), nDOM tree heights, accounts,
  live data, our own Valhalla server.

## Proposed architecture

Follows the template's "Frontend + backend (Vite + FastAPI)" stack
([`stacks.md`](../.agents/skills/project-init/references/stacks.md)):

```text
pipeline/   offline data pipeline (own uv project, owner: data)   → data/processed, data/web
backend/    FastAPI: loads the GraphML once, /api/route, /api/meta, /api/directions (Valhalla proxy)
frontend/   Vite + React + MapLibre GL: map, 3D buildings, shadows, route UI
prototype/  reference implementation of the UI and the cost function (read-only once frontend exists)
```

Routing moves from the browser (prototype) to the backend: one source of truth for the cost
function, a much smaller download for phones, and Valhalla calls with a cache.

Proposed API (to be written down as an ADR before the split, see `docs/workflow.md`):

```text
GET /api/meta                              hours, sun positions, attribution, coverage
GET /api/route?mode=bike|walk&from=lon,lat&to=lon,lat&hour=15&season=summer|winter
              &w_heat=1&w_danger=1.5&w_pm=0.5&w_rough=0.5
    → { fastest: {geojson, length_m, time_s, shade, danger, measured_share},
        cool_safe: {...}, sunny_segments: geojson }
GET /api/directions?route_id=…             German instructions via Valhalla trace_route (cached)
GET /data/…                                static GeoJSON / tiles from data/web
```

## Shared contracts and owners (to agree in hour 0)

| Contract / shared file | Proposed owner | Where |
|---|---|---|
| Data contract, `pipeline/`, `data/README.md` | data person | `docs/decisions/0001-data-contract.md` |
| API contract | backend person | `docs/decisions/0002-api.md` (new) |
| `backend/uv.lock`, `pipeline/uv.lock` | backend / data person | one owner each |
| `frontend/pnpm-lock.yaml`, design system | frontend person | `design-system/<project>/MASTER.md` |
| Deploy (Dockerfile, platform, data bundle) | lead | `Dockerfile` |

## Work packages (→ issues)

Each package names its files so that agents of different people do not touch the same files.
Size: S ≤ 1 h, M 1–3 h, L > 3 h (split before claiming).

### 1. Skeleton: `/project-init` with Vite + FastAPI (lead, S)

- Files: `backend/`, `frontend/`, `Makefile`, `Dockerfile`, `.github/workflows/app.yml`, `AGENTS.md` commands.
- Keep `pipeline/` as its own uv project; add `make data` (runs the pipeline) and the
  `pipeline` CI job (ruff + pytest, already in `.github/workflows/pipeline.yml`).
- Done when: `make install`, `make test`, `make dev` work; hello-world `/api/health`.

### 2. Data bundle for the team and the deploy (data, S)

- Files: `pipeline/shademap/` (no schema change), release notes.
- Publish `data/processed` (without `shadows.gpkg`) and `data/web` as a GitHub release asset
  (`data-2026-10-27.tar.zst`) and add a fetch step to `make data` that downloads it instead of
  recomputing. Ask the lead before publishing (outward-facing), and check the ATRAI licence first.
- Done when: a fresh worktree has all data in < 2 minutes without running the pipeline.

### 3. API contract ADR (backend, S) — blocks 4, 5, 6, 8, 9

- Files: `docs/decisions/0002-api.md`.
- Request and response shapes of `/api/meta`, `/api/route`, `/api/directions` (see above).

### 4. Backend: `/api/route` for bike and walk (backend, M)

- Files: `backend/app/routing.py`, `backend/app/main.py`, `backend/tests/test_routing.py`.
- Load `bike_shade.graphml` / `walk_shade.graphml` once at startup; snap points; Dijkstra on
  the cost from ADR 0001; fastest vs. cool & safe; `season=winter` uses `shade_h` instead of
  `1 − shade_h`.
- Tests on a small graph built from `data/sample/edges_*_sample.geojson`.
- Done when: the demo route returns the numbers from `pipeline/shademap/bike.py` (±1 %).

### 5. Backend: `/api/directions` Valhalla proxy (backend, S)

- Files: `backend/app/directions.py`, tests with a recorded response (no network in CI).
- `trace_route` with the route shape, `costing=bicycle|pedestrian`, `language=de-DE`, 5 s
  timeout, in-memory cache; denser shape sampling (≤ 15 m) to avoid the U-turn artefacts the
  prototype shows at the Hauptbahnhof.

### 6. Frontend: map shell (frontend, M)

- Files: `frontend/src/map/*`.
- MapLibre GL, grey OSM raster, 3D LoD2 buildings (`fill-extrusion` on `height`), shadow
  layer per hour, ATRAI danger layer, attribution from `/api/meta`. Port from `prototype/index.html`.

### 7. Design system (frontend, S, hour 0)

- Files: `design-system/<project>/MASTER.md` via `ui-ux-pro-max` (see `docs/workflow.md`).

### 8. Frontend: route planner UI (frontend, M) — needs 3, 6

- Files: `frontend/src/route/*`.
- Start/destination by tap and search (Nominatim or Photon, debounced, attribution), walk/bike,
  hour slider, weight sliders, result card (length, time, shade %, danger, measured share),
  sunny segments highlighted, error and empty states.

### 9. Frontend: winter mode and turn-by-turn list (frontend, S) — needs 5, 8

- Files: `frontend/src/route/*`.

### 10. Data: vector tiles for shadows and buildings (data, M)

- Files: `pipeline/shademap/export_tiles.py`.
- PMTiles via tippecanoe (or `ogr2ogr -f PMTiles`), one layer per hour. Phones then load
  kilobytes instead of 11–30 MB of GeoJSON per layer.

### 11. Data: any date and time (data, L, after the demo path works)

- Precompute shade for a grid of sun positions (elevation × azimuth), store per-edge values,
  pick the nearest grid point at query time.

### 12. Data: nDOM (DOM1 − DGM1) for tree heights and missing vegetation (data, L, needs approval)

- LGL 1 m rasters; median nDOM per tree crown; ray-marching shadow on the raster as a check.

### 13. Evaluation and tuning (anyone, M)

- Coverage map of ATRAI data; 3–5 demo routes with before/after numbers; sanity check
  against photos or a walk at 15:00; tune the default weights.

### 14. Deploy (lead, S) — needs 1, 2

- One container (template default), data bundle baked in or fetched at start; offline fallback
  on the demo laptop.

### 15. Pitch (anyone, M, day 2 afternoon)

- Story, 3-minute demo script on the demo journey, slides with the key numbers, backup video.

## Order

1. Hour 0: 1, 3, 7 (in parallel), then 2.
2. Demo path: 4, 6, 8 in parallel (they touch different folders), then 14.
3. Features: 5, 9, 10, 13.
4. Only if the demo path is solid: 11, 12.
5. Day 2 evening: feature freeze, 15.

## Risks and open questions

| Risk / question | Mitigation |
|---|---|
| ATRAI licence unknown | ask the organisers before showing it publicly; attribution in `meta.json` |
| Public Valhalla server is for demos only | cache in the backend; the app works without directions |
| Data size on phones (GeoJSON 11–30 MB per layer) | work package 10 (vector tiles) |
| ATRAI coverage is sparse (danger on 7 % of edges) | show `has_*` coverage in the UI; neutral value for unmeasured edges |
| Tree heights are estimated | work package 12; say so in the pitch |
| Pipeline needs ~400 MB of downloads | work package 2 (data bundle) |
