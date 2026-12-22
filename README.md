# Cool & Safe Routes Heilbronn

**The coolest and safest way through Heilbronn.** A walking and cycling route planner that
follows the shade of real 3D buildings and street trees, avoids the spots where sensor bikes
measured cars passing too close, and looks for sun instead in winter.

[![CI](https://github.com/jasuoh/green_city_hackathon/actions/workflows/app.yml/badge.svg?branch=dev)](https://github.com/jasuoh/green_city_hackathon/actions/workflows/app.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-0b3d79)](LICENSE)

Built by a team of six at the **Green City Hackathon Heilbronn, 27–29 October 2026** (theme:
climate adaptation). FastAPI, React, MapLibre and an offline Python data pipeline.

[Features](#what-you-can-do-in-the-app) · [How it works](#how-it-works) ·
[Run it](#run-it-locally) · [Data sources](#data-sources) · [Limits](#limits-and-next-steps) ·
[Team](#team-and-how-we-worked)

![The app: fastest route (orange) and cool & safe route (blue) from Hauptbahnhof to Pfühlpark on foot, 15 July at 15:00](docs/img/app_route.jpg)

*On foot from Hauptbahnhof to Pfühlpark on a summer afternoon: **3 more minutes for 22 more
percentage points of shade** (51 % instead of 29 %). The strip under the table shows where the
cool route is in shade, half shade or sun.*

---

## The problem

Heat is the climate risk people in Heilbronn feel most directly. Walking or cycling across the
city in full summer sun is exhausting, and for older people, children and anyone with a heart
condition it is a health risk. Yet every route planner only knows "fastest" or "shortest". Nobody
can tell you **which side of the street is in shade at 3 pm**, or **where cars overtake cyclists
dangerously close**.

## Our answer

You pick a start, a destination, walk or bike, and a time. The app compares two routes:

| | Fastest route | Cool & safe route |
|---|---|---|
| Optimises for | time only | time **plus** heat (sun at that minute), and on a bike danger, fine dust and rough surfaces |
| Shade on the demo route on foot (Hbf → Pfühlpark, 15 July, 15:00) | 29 % | **51 %**, +3 min |
| Same trip by bike | 33 % shade, danger 0.51 | **44 % shade, danger 0.47**, +0.4 min |

The card says it in one sentence ("+3 min for 22 points more shade"), so the trade-off is clear
before you leave.

![Close-up in 3D: the LoD2 buildings and the city's tree register along the route near the Marktplatz](docs/img/app_3d.jpg)

## What you can do in the app

- **Plan a route** by search (only places in Heilbronn), by tapping the map or a place name, or from a list of
  important places (Hauptbahnhof, Marktplatz, Bildungscampus, Programmierschule 42, parks …).
- **Walk or bike.** On foot the router uses both sides of the street and picks the shady one; by
  bike it rides on the right-hand side and also weighs measured danger, fine dust and roughness.
- **Any date and time.** Shade is computed **live** for the sun position you choose, not looked up
  from one precomputed day. Drag the time slider and the shadows on the map follow at once; the
  route follows when you let go. The **play button** runs the whole day in 3D.
- **Winter mode** flips the goal: the route now looks for **sun**.
- **Rain on the route.** The German Weather Service's rain radar (via Bright Sky) tells you whether
  your route stays dry, warns "rain in 15 min from 1.2 km", suggests the best time to leave in the
  next two hours, and when it rains the cool route looks for **cover** (tree crowns, passages)
  instead of shade.
- **Weather line** for the chosen hour ("Sunny, 20 % cloud"), from DWD forecasts and observations.
- **Compare** both routes: length, time, shade %, danger, and a shade strip along the cool route.
- **Turn-by-turn directions** in German or English, and a **simulated walk or ride** with a
  navigation view.
- **Walk it for real.** On a phone, over HTTPS, the map follows your GPS position and computes a new
  route when you leave the old one. Your position never ends up in the shared link.
- **Felt heat.** On sunny days the card estimates what the shade means for your body, for example
  "Cool route: feels 2 °C cooler".
- **Share** a route as a link or **QR code**: the whole plan lives in the URL.
- **3D map** with measured buildings, real-size tree crowns, live shadows, parks and water,
  danger spots and a fine-dust layer; every colour is explained in the legend.
- **German and English**, light and dark theme (automatic follows the sun at the chosen time),
  works on a phone (the planner becomes a bottom sheet).

## How it works

```mermaid
flowchart LR
  subgraph Open data
    OSM[OpenStreetMap<br/>walk + bike network]
    LOD[LGL LoD2<br/>3D buildings]
    TREES[Baumkataster<br/>Stadt Heilbronn]
    ATRAI[ATRAI sensor bikes<br/>overtaking distance, danger,<br/>PM2.5, roughness, speed]
  end
  subgraph "Pipeline (offline, ~10 min)"
    P[shademap:<br/>networks, building heights,<br/>tree crowns, map matching]
  end
  subgraph "Backend (FastAPI)"
    LIVE[live shade for any<br/>date and time]
    ROUTE[routing:<br/>fastest + cool & safe]
    API[/REST API/]
  end
  subgraph "Frontend (React + MapLibre)"
    UI[map, planner,<br/>route card, 3D]
  end
  OSM --> P
  LOD --> P
  TREES --> P
  ATRAI --> P
  P -->|data/processed/live| LIVE
  LIVE --> ROUTE --> API --> UI
  DWD[DWD weather + radar<br/>via Bright Sky] --> API
  VAL[Valhalla<br/>directions] --> API
  NOM[Nominatim<br/>search] --> API
```

1. **Shade from real geometry.** The pipeline builds the walk and bike networks of Heilbronn from
   OpenStreetMap (35,000 bike edges, one-way streets respected), takes building heights from the
   state survey's 3D model (LoD2, roof faces included) and tree positions and crown sizes from the
   city's tree register. Every street is sampled every 2 metres.
2. **Live sun position.** For a route request the backend computes the sun's elevation and azimuth
   for that exact minute (pvlib), casts the shadows of buildings and tree crowns in the area around
   the route, and measures how much of each street segment lies in shade: about 1.3 s for a
   4 × 4 km area, 1–3 s for a whole route request on a laptop. On foot it takes the shadier side of the street; by bike the right-hand side,
   where cyclists ride.
3. **Sensor-bike data.** Measurements of the ATRAI sensor bikes ridden in Heilbronn
   (Dec 2025 – Oct 2026) are snapped to the nearest bike edge (within 8–15 m) and averaged per
   street. **Danger** combines how far below the legal 1.5 m cars passed on average with ATRAI's
   risk index; **fine dust** (PM2.5) and **roughness** are ranked among the measured streets. Each
   becomes a criterion from 0 to 1; streets without measurements get the median and are marked.
   The riders' measured **speed** sets the riding time of each street.
4. **Route cost.** The fastest route minimises travel time. The cool & safe route minimises
   `time × (1 + heat + 1.5·danger + 0.5·fine dust + 0.5·roughness)`, where heat = 1 − shade at
   the chosen time (in winter: 1 − sun; when rain is on the way: 1 − cover). On foot only heat
   counts.

Method, assumptions and data quality: [`pipeline/README.md`](pipeline/README.md),
[`docs/data-report.md`](docs/data-report.md), and the decisions in [`docs/decisions/`](docs/decisions/).

## Run it locally

There is no public demo at the moment: the hackathon deployment has been switched off.

You need about **1.5 GB of free disk** (the full city data) and **10 minutes** for the first data run.

### Option A: everything in Docker (only Docker and git needed)

With [Docker Desktop](https://docs.docker.com/desktop/) (Windows needs WSL 2):

```bash
git clone https://github.com/jasuoh/green_city_hackathon.git
cd green_city_hackathon
docker compose up --build
```

The first start downloads the open data (~400 MB) and computes the city data into `./data`
(~10 min); later starts reuse it. Then open **<http://localhost:8000>**.

### Option B: native setup (for development)

**1. Tools.** Install these once:

| Tool | Version | Used by |
|---|---|---|
| [git](https://git-scm.com/) and `make` | any | everything (on Windows use **Git Bash**) |
| [uv](https://docs.astral.sh/uv/) | current | backend (Python 3.13) and pipeline (Python 3.12); uv installs Python itself |
| [Node.js](https://nodejs.org/) | 22 LTS | frontend |
| [pnpm](https://pnpm.io/installation) | 10 | frontend (`npm install -g pnpm@10`) |

**2. Install, fetch the data, start:**

```bash
git clone https://github.com/jasuoh/green_city_hackathon.git
cd green_city_hackathon
cp .env.example .env    # optional: ports and the data folder
make install            # backend, frontend and pipeline dependencies
make data               # downloads ~400 MB of open data, computes the city data (~10 min first run)
make dev                # backend on :8000 and frontend on :3000
```

**3. Open the app:**

| URL | What |
|---|---|
| <http://localhost:3000> | **the app** (React, hot reload; calls the backend through a proxy) |
| <http://localhost:8000/api/docs> | interactive API documentation |
| <http://localhost:8000/prototype/> | the first map prototype (plain HTML, kept as a fallback) |

Try the demo route: start **Hauptbahnhof**, destination **Pfühlpark**, on foot, 15:00 on a summer
day. Or open it directly:
<http://localhost:3000/?from=9.20726,49.14246&fromName=Hauptbahnhof&to=9.24219,49.14128&toName=Pf%C3%BChlpark&mode=walk&date=2026-07-15&time=15:00>

> **Without `make data`** the app still starts: the backend falls back to the small sample in
> `data/sample/` (about 600 × 600 m around the Marktplatz), and `/api/health` says
> `"data": "sample"`. Routes outside that area need the full data.

<details>
<summary><strong>What <code>make data</code> does (the pipeline)</strong></summary>

`make data` runs the shade pipeline in [`pipeline/`](pipeline/) step by step. You can also run the
steps yourself (`cd pipeline && uv run python -m <module>`):

| Step | Module | What it does | Time |
|---|---|---|---|
| 1 | `shademap.run_all` | downloads what is missing (OSM extract, LoD2 tiles, tree register, city boundary, ATRAI data) into `$DATA_DIR` (default `data/raw/`), builds the walk and bike networks, building heights and tree crowns, matches the sensor data to the bike network, computes shade for the reference day | ~6 min (first run ~10 min) |
| 2 | `shademap.export_web --no-shadows` | GeoJSON for the map in `data/web/` | ~3 min |
| 3 | `shademap.export_mvp` | the routing graph for the prototype | ~10 s |
| 4 | `shademap.export_live` | the time-independent inputs for live shade in `data/processed/live/` (building faces, trees, green areas, networks and their sample points); this is what the backend reads | short |

Useful extras: `run_all --radius 3000` computes only 3 km around the Marktplatz (~1 min),
`shademap.validate` runs plausibility checks, `shademap.bike --hour 15` prints a bike route
comparison in the terminal. The full list is in [`pipeline/README.md`](pipeline/README.md#commands).

</details>

### Tests and checks

```bash
make test     # backend, frontend and pipeline tests (no network needed)
make lint     # ruff, oxlint, prettier
make build    # production build of the frontend
make image    # the Docker image as deployed
```

<details>
<summary><strong>Troubleshooting</strong></summary>

| Symptom | Fix |
|---|---|
| Port 3000 or 8000 is taken | set `PORT` / `API_PORT` in `.env` |
| The app shows an old version after `git pull` or a branch switch | stop `make dev`, run `rm -rf frontend/node_modules/.vite`, start again, reload with Cmd/Ctrl+Shift+R |
| Routes fail outside the city centre, `/api/health` says `"sample"` | run `make data` |
| A route says "more than 300 m from a path" | the point is too far from the walk or bike network; pick a street |
| Directions say "not available right now" | the public Valhalla server is slow or down; the route itself still works |

</details>

## Data sources

All data is openly available; the app shows the attributions on the map.

| Data | Source | Licence |
|---|---|---|
| Streets, paths, buildings, parks, water, places | [OpenStreetMap](https://www.openstreetmap.org/) via Geofabrik | ODbL 1.0, © OpenStreetMap contributors |
| 3D buildings (LoD2) | [LGL Baden-Württemberg](https://www.lgl-bw.de/) | dl-de/by-2.0 |
| Tree register (Baumkataster) | [Stadt Heilbronn Open Data](https://opendata.heilbronn.de/dataset/baumkataster) | dl-de/by-2.0 |
| Sensor-bike data (overtaking distance, danger zones, PM2.5, roughness, speed) | [ATRAI](https://data.atrai.bike/) | not confirmed yet; ask ATRAI before you reuse it |
| Weather and rain radar | Deutscher Wetterdienst via [Bright Sky](https://brightsky.dev/) | CC BY 4.0 |
| Turn-by-turn directions | [Valhalla](https://valhalla1.openstreetmap.de) (FOSSGIS server) | public demo server, fair use |
| Base map | [OpenStreetMap tiles](https://tile.openstreetmap.org) | tile usage policy, © OpenStreetMap contributors |
| Address search | [Nominatim](https://nominatim.openstreetmap.org/) | ODbL, usage policy respected (no search-as-you-type, cached) |

Details, file sizes and fetch dates: [`data/README.md`](data/README.md).

## Repository layout

| Folder | What |
|---|---|
| [`frontend/`](frontend/) | the app: Vite + React + TypeScript, MapLibre GL, German and English |
| [`backend/`](backend/) | FastAPI: live shade, routing, tiles, search, weather, radar, directions |
| [`pipeline/`](pipeline/) | `shademap`: the offline data pipeline (OSMnx, Shapely, pvlib) |
| [`prototype/`](prototype/) | the first map page, kept as a fallback for the demo |
| [`data/`](data/) | data folders (downloads and results are git-ignored; small samples are committed) |
| [`design-system/`](design-system/) | colours, type and components of the app ([MASTER.md](design-system/cool-safe-routes/MASTER.md)) |
| [`docs/`](docs/) | plan, decisions (ADRs), data report, workflow, incidents |

API overview: `GET /api/route`, `/api/shadows/{x}/{y}`, `/api/buildings/{x}/{y}`,
`/api/trees/{x}/{y}`, `/api/danger/{x}/{y}`, `/api/air/{x}/{y}`, `/api/green`, `/api/geocode`,
`/api/places`, `/api/weather`, `/api/radar`, `POST /api/directions`, `/api/health`. The
contract is in [ADR 0002](docs/decisions/0002-live-shade-and-api.md); the complete, current list
is in the live docs at `/api/docs`.

## Limits and next steps

- **Measured data is thin in places.** Danger data covers about 7 % of the bike network and fine
  dust 13 %, along the routes the sensor bikes rode; unmeasured streets count as neutral and the
  app says so. More rides make the router better.
- **Trees are modelled**, not measured: crown size from the tree register, height estimated.
  Tree heights from the LGL surface model (nDOM) are the next step.
- **Public services.** Directions (Valhalla) and search (Nominatim) use free public servers; a
  production version would run its own.
- **Heilbronn only** for now, but every step works for any German city with LoD2 data and a
  tree register.

## Team and how we worked

Built in three days by [@jasuoh](https://github.com/jasuoh), [@ivo-corr](https://github.com/ivo-corr),
[@tobicore8](https://github.com/tobicore8), [@zojascekic](https://github.com/zojascekic),
[@vasilevadiana](https://github.com/vasilevadiana) and [@erraii](https://github.com/erraii).

Six people worked in parallel, each with an AI coding agent (Claude Code), on one repository:
every task is a GitHub issue, every change a small pull request with tests and evidence, reviewed
by a fresh agent before merging. The rules are in [`AGENTS.md`](AGENTS.md), the workflow in
[`docs/workflow.md`](docs/workflow.md), and the hackathon template we started from in
[`docs/hackathon-template.md`](docs/hackathon-template.md).

## License

Code: MIT, see [`LICENSE`](LICENSE). Data keeps the licences of its sources (table above).
Vendored skills keep their own licences ([`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)).
