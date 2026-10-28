# Prototype: cool & safe walking and bike routing in the browser

A single static page (`index.html`) that proved the data works before the real frontend
exists. It is the reference for the frontend and backend work packages in
[`docs/plan.md`](../docs/plan.md), not the product.

What it does:

- MapLibre GL map with a grey OSM base map, 3D LoD2 buildings and a 2D/3D toggle.
- Shadow layer for the chosen date and time (tiles from `/api/shadows`) and ATRAI danger spots.
- Start and destination by address search (`/api/geocode`, Nominatim) or by clicking the map;
  any date and time, by bike or on foot. The backend (`/api/route`) computes shade for the route area and two routes:
  *fastest* (travel time) and *cool & safe* (combined cost from
  [`docs/decisions/0001-data-contract.md`](../docs/decisions/0001-data-contract.md)), with
  sliders for heat, danger, PM2.5 and roughness (on foot only heat counts: ATRAI measures bike lanes). Sunny segments of the cool & safe route are dashed yellow.
- German turn-by-turn instructions from the public Valhalla server (`trace_route`) and an
  optional Valhalla comparison route.
- Navigation: "Route starten" follows the cool & safe route with the phone's position
  (Geolocation API): remaining distance and time, shade or sun right now, the next turn. Shade
  and route use the current time; every 5 minutes the shadows and the route from the current
  position are computed again. More than 40 m off the route for two fixes plans a new route from
  there; if that fails (e.g. outside Heilbronn), the old route stays. The screen stays on (Wake
  Lock API). Location needs HTTPS or `localhost`; "Gehen
  simulieren" walks the whole route in about a minute, for desks and the pitch.

## Run it

It needs the backend, which computes shade, routes and shadows for any date and time
([ADR 0002](../docs/decisions/0002-live-shade-and-api.md)) and also serves this page:

```bash
make dev
```

Open <http://localhost:8000/prototype/>. Search a start and a destination (or click the map),
pick the date and time. Shadows come as tiles from `/api/shadows` from zoom 15. Which data is
used depends on what exists (`/api/health` reports it as `data`):

| Situation | Data | What you see |
|---|---|---|
| after `make data` (`data/processed/live`, `data/web`) | whole city; the page loads `data/web/buildings.geojson` (19 MB) and `data/web/mvp/bike_graph.json` (6 MB) for the danger layer | no notice |
| fresh clone | the committed sample of about 600 × 600 m around Marktplatz and Kiliansplatz (`data/sample/live`, `buildings_sample.geojson`, `bike_graph_sample.json`) | yellow notice "Beispieldaten" with the hint to run `make data` |
| backend not running (e.g. a plain file server) | – | notice "Backend nicht erreichbar" with the right command |

For the whole city, run `make data` once (about 400 MB download, ~10 min) and restart the server.

## Known limits

- Everything is loaded into the browser; fine on a laptop, slow on a phone (vector tiles: plan item 10).
- Valhalla instructions can contain a short U-turn near the Hauptbahnhof because the route shape is sampled every 25 m.
- The public Valhalla server is for demos only; do not put it behind heavy traffic.
- Buildings are drawn as flat-roofed boxes at their measured height; the shadow model itself uses the real roof faces.
