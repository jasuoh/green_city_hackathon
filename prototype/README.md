# Prototype: cool & safe bike routing in the browser

A single static page (`index.html`) that proved the data works before the real frontend
exists. It is the reference for the frontend and backend work packages in
[`docs/plan.md`](../docs/plan.md), not the product.

What it does:

- MapLibre GL map with a grey OSM base map, 3D LoD2 buildings and a 2D/3D toggle.
- Shadow layer for the chosen date and time (tiles from `/api/shadows`) and ATRAI danger spots.
- Start and destination by address search (`/api/geocode`, Nominatim) or by clicking the map;
  any date and time. The backend (`/api/route`) computes shade for the route area and two routes:
  *fastest* (travel time) and *cool & safe* (combined cost from
  [`docs/decisions/0001-data-contract.md`](../docs/decisions/0001-data-contract.md)), with
  sliders for heat, danger, PM2.5 and roughness. Sunny segments of the cool & safe route are dashed yellow.
- German turn-by-turn instructions from the public Valhalla server (`trace_route`) and an
  optional Valhalla comparison route.

## Run it

It needs the generated data (not in Git, see [`pipeline/README.md`](../pipeline/README.md)) and
the backend, which computes shade, routes and shadows for any date and time
([ADR 0002](../docs/decisions/0002-live-shade-and-api.md)) and also serves this page:

```bash
make data    # once
make dev
```

Open <http://localhost:8000/prototype/>. Search a start and a destination (or click the map),
pick the date and time. The page loads `data/web/buildings.geojson` (19 MB) and, for the danger
layer, `data/web/mvp/bike_graph.json` (6 MB); shadows come as tiles from `/api/shadows` from zoom 15.

## Known limits

- Everything is loaded into the browser; fine on a laptop, slow on a phone (vector tiles: plan item 10).
- Valhalla instructions can contain a short U-turn near the Hauptbahnhof because the route shape is sampled every 25 m.
- The public Valhalla server is for demos only; do not put it behind heavy traffic.
- Buildings are drawn as flat-roofed boxes at their measured height; the shadow model itself uses the real roof faces.
