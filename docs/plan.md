# Plan: Cool & Safe Routes Heilbronn

Status 2026-10-27 evening, after #12. Green City Hackathon Heilbronn (27–29 Oct 2026, theme:
climate adaptation). Feature freeze Wednesday 2026-10-28 evening, pitch Thursday 2026-10-29.
Issues are the task list; this file explains the plan, who works where and in which order.

**Update 2026-10-28:** the React web app until the deadline (two frontend, two backend) is planned in
[`frontend-plan.md`](frontend-plan.md) ([ADR 0003](decisions/0003-react-frontend.md), accepted).

## In short

**The idea:** in summer, people walking or cycling through Heilbronn get an app that shows
them the way **in the shade**. In winter, the same app finds the **sunny** way. For cyclists it
also avoids streets where cars pass too close.

**What we have (on `dev`):**

- A backend that computes shade **live for any date and time** from the 3D buildings and trees,
  and returns the fastest and the cool & safe bike route ([ADR 0002](decisions/0002-live-shade-and-api.md)).
- A map page (`prototype/`, served by the backend) that already does demo steps 1, 3 and 5, and
  step 4 with a date and time picker: address search, both routes with shade and danger, winter mode.
- Right after cloning, everything runs on a committed sample around the Marktplatz; the whole
  city needs `make data` (about 10 min, 400 MB) until the data bundle exists.

**What is missing for the demo:** a public URL with the whole city (#6), a map that is fast on a
phone (#7, #8), walking routes (#9), a time slider (#10) and robust directions (#11).

## Pitch

The coolest **and** safest way through Heilbronn. A walking and cycling router that avoids heat
by following shade from real 3D buildings and street trees, avoids danger spots measured by
sensor bikes, and switches to the sunniest route in winter.

## What already exists

| Piece | Where | Status |
|---|---|---|
| Shade pipeline (walk + bike, whole city) and the live inputs (`export_live`) | [`pipeline/`](../pipeline/README.md) | done, tested |
| Live shade and routing API: `/api/route`, `/api/shadows`, `/api/geocode`, `/api/health` | [`backend/`](../backend/), [ADR 0002](decisions/0002-live-shade-and-api.md) | done for bike, tested |
| Map page: search, two routes, date and time, winter mode, shadows, danger layer, Valhalla directions | [`prototype/`](../prototype/README.md) | working; not phone-optimised |
| Sample fallback (backend and map work without `make data`) | [`data/sample/`](../data/sample/) | done (#12) |
| One-command setup (`scripts/setup.py`, Docker Compose), Windows support | [`docs/setup.md`](setup.md) | done |
| Data sources, licences, attribution | [`data/README.md`](../data/README.md) | done; ATRAI licence open |
| Data contract (fields, units, ranges) | [`docs/decisions/0001-data-contract.md`](decisions/0001-data-contract.md) | proposed |
| Data quality report (OSM vs. LoD2, trees) | [`docs/data-report.md`](data-report.md) | done |
| React app | [`frontend/`](../frontend/) | empty Vite skeleton |

Key numbers for the pitch:

- LoD2 gives measured heights for 60,296 building bodies; OSM has heights for only 21 %.
- Trees: 43,031 from the Baumkataster plus 950 from OSM.
- ATRAI data covers speed on 34 %, roughness on 30 %, PM2.5 on 13 % and danger on 7 % of the bike edges.
- Demo route Hauptbahnhof → Pfühlpark, 15 July 15:00, by bike, live shade (2026-10-27):

  | Route | Length | Shade |
  |---|---:|---:|
  | fastest | 2.63 km | 41 % |
  | cool & safe | 2.66 km (+1 %) | 53 % |

## Architecture

```text
pipeline/   offline data pipeline (own uv project)  → data/processed (live inputs), data/web (map layers)
backend/    FastAPI: loads LIVE_DATA_DIR or data/processed/live once (else data/sample/live),
            computes shade per request; /api/route, /api/shadows, /api/geocode, /api/health;
            serves prototype/, data/web and data/sample in dev
frontend/   Vite + React: empty; used only if #8 decides for it
prototype/  the map page the demo runs on today
```

The API is fixed in [ADR 0002](decisions/0002-live-shade-and-api.md). Planned additions, each
with its issue: `mode=walk` on `/api/route` (#9), buildings and danger spots per tile (#7),
`/api/directions` with a cache (#11). An API change updates ADR 0002 in the same PR.

## Working on day 2

### Areas

Each area works in its own folders, so parallel agents do not touch the same files. Everyone
branches from `origin/dev` and opens PRs into `dev` (AGENTS.md section 4); the lead
fast-forwards `main` to `dev` when the deploy (#6) needs it.

| Area | Folders | Issues |
|---|---|---|
| **Data** | `pipeline/`, `data/` | data access for everyone (WP 2), walk export (blocks #9), evaluation (WP 13) |
| **Backend** | `backend/` | #7 tiles, #9 walk API, #11 directions |
| **Frontend** | `prototype/` or `frontend/` (after #8), `design-system/` | #8 decision and phone layout, #10 time slider, design system (WP 7) |
| **Lead** | `Makefile`, `Dockerfile`, CI, docs | #6 deploy, owners in `IDEA.md`, merges, pitch (WP 15) |

"WP n" is a work package of this plan, "#n" a GitHub issue or PR. Missing issues, to create
first thing on day 2: data access (WP 2), walk export in `export_live` (blocks #9), design
system (WP 7), evaluation (WP 13), pitch (WP 15). One issue has one writer, so the walk work is
split: the data person exports the walk network, the backend person adds `mode=walk` (#9).

### Laptop or cloud session

Both work; a [cloud session](https://code.claude.com/docs/en/claude-code-on-the-web) clones the
repo from GitHub, and Claude runs the commands in the cloud VM. From the documentation, not yet
tested on this repo:

- **Good for the cloud:** data and backend issues (tests, no browser). Docker is available there,
  so `make image` works.
- **Laptop for UI issues:** the browser and mobile checks (`playwright-cli`, `taste-skill`) need
  Chrome, which the cloud VM does not offer.
- **Set up the cloud environment once per person:** setup script `make install`; network access
  "Trusted" (package registries and GitHub). `make data` additionally needs the data hosts
  (`download.geofabrik.de`, `opengeodata.lgl-bw.de`, `opendata.heilbronn.de`, `data.atrai.bike`,
  `api.atrai.bike`, `nominatim.openstreetmap.org`) under "Custom".
- **Known gaps:** cloud sessions do not install the plugins from `.claude/settings.json`
  (superpowers, frontend-design): enable the skills on claude.ai. `gh` commands that use GraphQL
  are blocked; Claude falls back to `gh api`. No session links in commits or PRs (AGENTS.md).

### Data access for the team and the cloud (decision for day 2)

Every new laptop checkout and every new cloud session starts without the city data. `make data`
takes about 10 minutes and is too slow for a cached cloud setup script (about 5 minutes).
The app needs about 75 MB: `data/processed/live/` (50 MB), `data/web/buildings.geojson` (19 MB)
and `data/web/mvp/bike_graph.json` (6 MB); as a compressed bundle 39 MB (measured 2026-10-27). The repo is private, so anything on GitHub
is visible to the collaborators only.

| Option | How | For | Against |
|---|---|---|---|
| A. `make data` everywhere | as today | nothing to build | ~10 min per checkout and session, load on the data providers |
| B. Release bundle | the data owner uploads the bundle as a release on the private repo; `make data-fetch` downloads it (also in the cloud setup script) | seconds, repo stays small | needs a GitHub login; download from a cloud session to test |
| C. Data in Git | commit the ~75 MB once (largest file 25 MB) | works with a plain clone, in the cloud, Docker and deploy | repo grows; changes the AGENTS.md rule "only small samples in Git" |

Proposal: B, tested in one cloud session; C if that fails. #6 (deploy) uses the same bundle;
before it goes on a public URL, the ATRAI licence must be confirmed.

## Shared contracts and owners

The owners are named in [`IDEA.md`](../IDEA.md) (fill in at the start of day 2):

| Contract / shared file | Proposed owner | Where |
|---|---|---|
| Data contract, `pipeline/`, `data/README.md`, `pipeline/uv.lock` | data person | `docs/decisions/0001-data-contract.md` |
| API contract, `backend/uv.lock` | backend person | [ADR 0002](decisions/0002-live-shade-and-api.md) |
| `frontend/pnpm-lock.yaml`, design system | frontend person | `design-system/<project>/MASTER.md` |
| Deploy (Dockerfile, platform, data bundle), `Makefile` | lead | `Dockerfile`, `Makefile` |

## Work packages

Size: S ≤ 1 h, M 1–3 h, L > 3 h (split before claiming).

| WP | Package | Area | Status |
|---|---|---|---|
| 1 | Skeleton (Vite + FastAPI, `make`, CI) | lead | done (#3) |
| 2 | Data bundle for the team and the deploy | data | open, decision first (see above); no issue yet |
| 3 | API contract ADR | backend | done: [ADR 0002](decisions/0002-live-shade-and-api.md) |
| 4 | `/api/route` for bike and walk | data + backend | bike done (#12); walk done (`mode=walk`, export in `export_live`) |
| 5 | `/api/directions` Valhalla proxy | backend | #11 |
| 6 | Map shell | frontend | done in `prototype/`; React only if #8 decides so (spec below) |
| 7 | Design system | frontend | open; no issue yet |
| 8 | Route planner UI | frontend | done in `prototype/` except walk/bike switch; phone layout: #8 |
| 9 | Winter mode and turn-by-turn list | frontend | winter done; robust directions: #11 |
| 10 | Light map layers for phones | backend | #7 (tiles from the backend instead of vector tiles) |
| 11 | Any date and time | data | done: live shade (ADR 0002) |
| 12 | nDOM tree heights | data | later, needs approval |
| 13 | Evaluation and tuning | anyone | open; no issue yet |
| 14 | Deploy | lead | #6, needs WP 2 and the ATRAI licence |
| 15 | Pitch | anyone | open; no issue yet |
| – | Time slider | frontend | #10, needs #8 |

### WP 2. Data bundle for the team and the deploy (data, S)

- Files: `Makefile` (`data-fetch`, `data-bundle`), a small pack/unpack script with tests, `data/README.md`.
- Bundle: `data/processed/live/`, `data/web/buildings.geojson`, `data/web/mvp/bike_graph.json`,
  `data/web/meta.json`, with a checksum; the walk files join it once the walk export exists. Ask the lead before uploading (outward-facing).
- Done when: a fresh checkout and a fresh cloud session have the whole city in under 2 minutes.

### WP 5. `/api/directions` Valhalla proxy (backend, S) → #11

- `trace_route` with the route shape, `costing=bicycle|pedestrian`, `language=de-DE`, 5 s
  timeout, in-memory cache; denser shape sampling (≤ 15 m) to avoid the U-turn artefacts the
  prototype shows at the Hauptbahnhof.
- Files: `backend/app/directions.py`; tests with a recorded response (no network in CI).

### WP 6 and WP 8. React map shell and route planner (frontend, M each), only if #8 picks React

- Port from `prototype/index.html`: MapLibre GL, grey OSM raster, 3D LoD2 buildings
  (`fill-extrusion` on `height`), shadow tiles, ATRAI danger layer, attribution.
- Route planner: start and destination by tap and search (attribution, search on submit),
  walk/bike, time, weight sliders, result card (length, time, shade %, danger, measured share),
  sunny segments highlighted, error and empty states.

### WP 7. Design system (frontend, S, first on day 2)

- Files: `design-system/<project>/MASTER.md` via `ui-ux-pro-max` (see `docs/workflow.md`).
- Needed before any UI issue (#8, #10), because UI work follows `MASTER.md`.

### WP 12. nDOM (DOM1 − DGM1) for tree heights and missing vegetation (data, L, needs approval)

- LGL 1 m rasters; median nDOM per tree crown; ray-marching shadow on the raster as a check.

### WP 13. Evaluation and tuning (anyone, M)

- Coverage map of ATRAI data; 3–5 demo routes with before/after numbers; sanity check
  against photos or a walk at 15:00; tune the default weights.

### WP 15. Pitch (anyone, M, day 3 morning)

- Story, 3-minute demo script on the demo journey, slides with the key numbers, backup video.

The other open packages are specified in their issues (#6–#11).

## Order

1. **Day 2 morning (lead, 30 min):** owners in `IDEA.md`; decide #8 (prototype or React) and the
   data access (above); create the missing issues; everyone checks their setup
   (`python scripts/setup.py check`, plugins, Chrome for UI work).
2. **Day 2, in parallel:** data access (WP 2) and the design system (WP 7) first, because #6 and
   the UI issues build on them; then #6, #7, the walk export and #9, #11 and the phone layout (#8).
3. **Day 2 afternoon:** #10 time slider, evaluation (WP 13); deploy the demo route and test it on a phone.
4. **Day 2 evening:** feature freeze; only fixes after that.
5. **Day 3 morning:** pitch (WP 15), backup video, final check of the deployed URL.

## Risks and open questions

| Risk / question | Mitigation |
|---|---|
| ATRAI licence unknown | ask the organisers before showing it publicly; attribution in `meta.json` |
| Public Valhalla server is for demos only | #11 (cache in the backend); the app works without directions |
| Map too heavy for phones (19 MB buildings, 6 MB graph) | #7 |
| Data not available in fresh checkouts and cloud sessions | WP 2 (data access) |
| Venue network or public services (Valhalla, Nominatim, OSM tiles) down during the pitch | offline fallback on the demo laptop: local `make dev` with the full data, plus the backup video |
| Cloud sessions untested on this repo | try one session early on day 2 (`make install`, `make test`, `make image`) |
| ATRAI coverage is sparse (danger on 7 % of edges) | show coverage in the UI; neutral value for unmeasured edges |
| Tree heights are estimated | WP 12 later; say so in the pitch |
| Nominatim is a public service with a strict usage policy | fine for the demo; a real deployment needs its own geocoder |
