# Prototype: cool & safe bike routing in the browser

A single static page (`index.html`) that proved the data works before the real frontend
exists. It is the reference for the frontend and backend work packages in
[`docs/plan.md`](../docs/plan.md), not the product.

What it does:

- MapLibre GL map with a grey OSM base map, 3D LoD2 buildings and a 2D/3D toggle.
- Shadow layer per hour (08–20 h, 15 July) and ATRAI danger spots.
- Click a start and a destination; the page computes two routes in the browser with Dijkstra:
  *fastest* (travel time) and *cool & safe* (combined cost from
  [`docs/decisions/0001-data-contract.md`](../docs/decisions/0001-data-contract.md)), with
  sliders for heat, danger, PM2.5 and roughness. Sunny segments of the cool & safe route are dashed yellow.
- German turn-by-turn instructions from the public Valhalla server (`trace_route`) and an
  optional Valhalla comparison route.

## Run it

Right after cloning, from the repository root:

```bash
python3 -m http.server 8765
```

Open <http://localhost:8765/prototype/>. Which data the page uses:

| Situation | Data | What you see |
|---|---|---|
| `data/web/` exists (after `make data`) | whole city: `data/web/mvp/bike_graph.json` (6 MB), `buildings.geojson` (19 MB), `shadows/shadow_HH.geojson` (11–18 MB each) | no notice |
| only the committed samples (fresh clone) | about 600 × 600 m around Marktplatz and Kiliansplatz: `data/sample/bike_graph_sample.json`, `buildings_sample.geojson`, `shadows/shadow_HH_sample.geojson` | yellow notice "Beispieldaten" with the hint to run `make data` |
| neither (server started in the wrong folder) | – | notice "Keine Daten gefunden" with the right command |

For the whole city, run `make data` once (about 400 MB download, ~10 min), then reload the page.

## Known limits

- Everything is loaded into the browser; fine on a laptop, slow on a phone (vector tiles: plan item 10).
- Valhalla instructions can contain a short U-turn near the Hauptbahnhof because the route shape is sampled every 25 m.
- The public Valhalla server is for demos only; do not put it behind heavy traffic.
- Buildings are drawn as flat-roofed boxes at their measured height; the shadow model itself uses the real roof faces.
