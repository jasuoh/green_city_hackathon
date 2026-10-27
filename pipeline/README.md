# Shade pipeline (`shademap`)

Computes, for every edge of Heilbronn's walk and bike network, the share of the edge that lies
in shade at each hour from 08:00 to 20:00 on a reference summer day (15 July). For the bike
network it also attaches measured danger, PM2.5, roughness and speed from the ATRAI sensor
bikes. The backend and frontend consume the results; the browser prototype in
[`prototype/`](../prototype/) shows that routing on them works.

Data sources, licences and attribution: [`data/README.md`](../data/README.md).
Output fields and units: [`docs/decisions/0001-data-contract.md`](../docs/decisions/0001-data-contract.md).
Data quality findings: [`docs/data-report.md`](../docs/data-report.md).

## Setup

Needs [uv](https://docs.astral.sh/uv/) (Python 3.12 is installed by uv). All commands run in this folder.

```bash
cd pipeline
uv sync
```

Raw downloads go to `$DATA_DIR` (default `data/raw/` in the repository root). In your main
checkout, set `DATA_DIR` in `.env` to the absolute path of `data/raw/` so that every worktree
shares one download (see [`docs/workflow.md`](../docs/workflow.md#data)). The pipeline reads
`DATA_DIR` from the environment, so pass the file with `--env-file`:

```bash
uv run --env-file ../.env python -m shademap.run_all
```

Without a `.env`, the default `data/raw/` is used.

## Commands

| Purpose | Command (in `pipeline/`) | Time |
|---|---|---|
| Fetch raw data only (OSM, tree register, boundary) | `uv run python -m shademap.download` (`--force` downloads again) | ~1 min + download |
| **Compute everything** (walk + bike, shadows, ATRAI; downloads what is missing) | `uv run python -m shademap.run_all` | ~6 min (first run ~10 min) |
| Only 3 km around the Marktplatz | `uv run python -m shademap.run_all --radius 3000` | ~1 min |
| OSM buildings only (comparison) | `uv run python -m shademap.run_all --buildings osm --out ../data/processed_osm` | ~4 min |
| Frontend export (GeoJSON in `data/web/`) | `uv run python -m shademap.export_web` | ~3 min |
| Prototype graph (`data/web/mvp/bike_graph.json`) | `uv run python -m shademap.export_mvp` | ~10 s |
| Committed samples incl. prototype sample graph (`data/sample/`) | `uv run python -m shademap.export_sample` | ~10 s |
| Plausibility checks | `uv run python -m shademap.validate` | ~20 s |
| Check maps at 10, 14, 18 h | `uv run python -m shademap.maps` | ~10 s |
| Walking demo (Hbf → Marktplatz) | `uv run python -m shademap.route_demo` | ~10 s |
| Bike demo (fastest vs. coolest vs. combined) | `uv run python -m shademap.bike [--hour 15] [--from LON LAT] [--to LON LAT]` | ~15 s |
| Tests (no network, no data needed) | `uv run pytest` | ~15 s |
| Lint / format | `uv run ruff check .` · `uv run ruff format .` | – |

Typical order for a fresh checkout:

```bash
uv sync
uv run python -m shademap.run_all
uv run python -m shademap.export_web
uv run python -m shademap.export_mvp
uv run python -m shademap.validate
```

Then open the prototype from the repository root:

```bash
python3 -m http.server 8765
```

and go to <http://localhost:8765/prototype/>.

## Outputs

| File | Content |
|---|---|
| `data/processed/edges_shade.gpkg` | walk edges: `u, v, key, length, highway, name, shade_08 … shade_20` |
| `data/processed/edges_bike.gpkg` | bike edges: as above plus `atrai_*`, `crit_*`, `has_*` |
| `data/processed/{walk,bike}_shade.graphml` | the same graphs for OSMnx/networkx (`ox.load_graphml`) |
| `data/processed/shadows.gpkg` | one layer per hour `shadow_08 … shadow_20`, one MultiPolygon each (~210 MB) |
| `data/processed/buildings_heights.gpkg` | buildings with `height`, `height_source` (`lod2` / `height` / `levels` / `default`) |
| `data/processed/trees.gpkg` | trees used: `source`, `crown_d`, `crown_src`, `height` |
| `data/processed/stats.csv`, `sun_positions.csv` | mean shade per hour and network, sun elevation and azimuth |
| `data/web/…` | GeoJSON in WGS84 for the frontend, see `shademap/export_web.py` |

All `data/processed` files are in EPSG:25832; `data/web` and `data/sample` are in WGS84.

## Modules

| Module | Job |
|---|---|
| `config.py` | every constant and assumption in one place (paths, hours, defaults) |
| `download.py` | fetch OSM PBF, tree register, city boundary |
| `extract_osm.py` | clip the PBF into `walk.osm`, `bike.osm`, `features.osm` (OSMnx filters) |
| `heights.py` | OSM building heights and tag coverage |
| `lod2.py` | fetch and parse LGL LoD2 CityGML; merge with OSM buildings |
| `trees.py` | tree register + OSM trees, crown and height estimates |
| `shadows.py` | sun position (pvlib) and shadow geometry: prisms, LoD2 faces, tree crowns |
| `edges.py` | load the networks, sample lines per edge, shade share |
| `atrai.py` | fetch ATRAI collections and map them onto bike edges |
| `bike.py` | combined bike cost and demo routes |
| `run_all.py` | the whole run |
| `export_web.py`, `export_mvp.py`, `export_sample.py` | exports for frontend, prototype and samples |
| `validate.py`, `maps.py`, `route_demo.py` | checks, maps, walking demo |

## Method and assumptions

**Sun:** pvlib, Europe/Berlin (CEST), 15 July 2026, hourly 08–20, at the Marktplatz
(49.143 N, 9.219 E). Below 3° elevation every edge counts as fully shaded. At 20:00 the sun is
still at 11°.

**Buildings (default `--buildings lod2`):**

- The LGL LoD2 model is the main source (60,296 bodies, 680,933 faces). The shadow of each body
  is the union of the parallel projections of all its faces onto its own ground level. This is
  exact for any roof shape: a gable roof casts a shorter shadow at the eaves than at the ridge.
- An OSM building is kept only if its representative point lies outside every LoD2 footprint
  (5,620 buildings, mostly sheds and allotment huts).

**Buildings (OSM fallback):** a prism on flat ground. The shadow is the union of the footprint,
its copy shifted by L = h / tan(elevation) away from the sun, and the parallelogram of every
ring edge with its shifted copy (Minkowski sum, courtyards included). Height order:

1. `height`.
2. `building:levels` × 3 m + `roof:height`, or + 1.5 m without `roof:height`.
3. Default by type: garage 3 m, house/detached/semidetached 7 m, residential/apartments 12 m,
   commercial/retail 10 m, otherwise 8 m.

The bottom is `min_height`, otherwise `building:min_level` × 3 m, otherwise 0.

**Trees:**

- The tree register has priority. OSM `natural=tree` is added only if no register tree lies
  within 3 m. `tree_row` lines are split into one tree every 8 m.
- Crown: `KRONE_DM`. If it is ≤ 2 m (the register's placeholder for non-city trees) or missing,
  it is estimated from the trunk as 20 × girth / π, limited to 2–15 m; the larger value wins.
  OSM trees use `diameter_crown`, otherwise 6 m.
- Height: the register has no heights, so H = clip(1.4 × crown + 2, 3, 30) m.
- Shadow: a circle with radius crown/2, shifted by 0.7 H / tan(elevation) away from the sun.

**Edge shade:**

- Points every 2 m along each edge, end points included.
- Walk network: streets (any `highway` except footway/path/pedestrian/steps) also get a
  parallel line on each side (offset `width`/2, otherwise 5 m). The edge value is the maximum
  of the three lines, because pedestrians can choose the shady side.
- Bike network: one-way streets are respected. Car-free ways are sampled on the centre line;
  streets only on the right-hand side in the direction of travel (offset max(`width`/2 − 1 m,
  1.5 m), otherwise 3 m).
- Point test: an STRtree over all shadow pieces; `shadows.gpkg` is the union per 500 m tile.

**ATRAI criteria on bike edges** (`crit_*` in 0–1, 1 = bad):

- `crit_danger`: mean of clip((150 − overtaking distance cm) / 100, 0, 1) and the percentile
  rank of ATRAI's Risk Index Overtaking. 150 cm is the legal minimum passing distance in
  built-up areas.
- `crit_pm`: percentile rank of the PM2.5 median, edges with at least 3 readings only.
- `crit_rough`: clip(Normalized Roughness / 40, 0, 1).
- Ranks are used because ATRAI's indices are relative (median risk 0.86) and PM2.5 is low in
  absolute terms (median 3.2 µg/m³). Edges without measurements carry the median and
  `has_* = false`.
- Coverage of bike edges: speed 34 %, roughness 30 %, PM2.5 13 %, danger 7 %.

**Bike cost:** `t × (1 + w_heat·(1 − shade_HH) + w_danger·crit_danger + w_pm·crit_pm + w_rough·crit_rough)`,
with t from the measured ATRAI speed (5–35 km/h, otherwise 15 km/h). Default weights: heat 1.0,
danger 1.5, PM 0.5, roughness 0.5.

**Simplifications:**

- Flat terrain: each building's shadow falls onto its own ground level.
- No light through crowns: tree shadow counts as full shade.
- Bridges and other structures in LoD2 count as buildings.
- Buildings outside the city boundary cast no shadow into it.
- One reference day only; other dates need a grid of sun positions (see `docs/plan.md`).

## Checks

- `uv run pytest`: synthetic geometry only, for example:
  - a 10 × 10 × 10 m cube at 45° elevation and 180° azimuth casts a shadow 10 m to the north, 200 m² in total;
  - an L-shape compared with a brute-force Minkowski sum;
  - courtyards, a floating building part, a gable roof.
- `uv run python -m shademap.validate`:
  - shadows point west at 08:00, north at 13:00 and east at 18:00;
  - the mean shade is lowest at 14:00.

## Runtime

Apple Silicon laptop, whole city: 100 km², walk network 51,684 edges (3,325 km), bike network
34,986 edges (2,911 km). `run_all` with cached data takes about 5.5–6 minutes; most of it is the
13 hourly shadow unions.
