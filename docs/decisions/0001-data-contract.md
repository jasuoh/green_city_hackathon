# 0001 – Data contract of the shade pipeline

- **Date:** 2026-10-27
- **Status:** proposed
- **Deciders:** data owner (pipeline), backend owner, frontend owner

## Context

Backend and frontend are built in parallel by several people and agents on top of the pipeline
output. A renamed field or a changed unit would break everyone at once, so the fields, units and
value ranges are fixed here. The pipeline (`pipeline/shademap/`) and this file have one owner
(see `IDEA.md`).

## Decision

The pipeline delivers the files below with exactly these fields. Changes need a new ADR, or an
update of this one, by the data owner, plus a heads-up in the backend and frontend issues.

### Common

- Reference day `2026-07-15`, hours `HH` = `08` … `20`, local time Europe/Berlin (CEST).
- `shade_HH`: float 0–1, share of the edge in shadow at HH:00 (0 = full sun, 1 = full shade).
  Below 3° sun elevation the value is 1.
- CRS: `data/processed/*` EPSG:25832 (metres); `data/web/*` and `data/sample/*` EPSG:4326 (RFC 7946 GeoJSON).
- Edge ids: `u`, `v` (OSM node ids), `key` (parallel edges), as in OSMnx.

### Walk edges (`edges_shade.gpkg`, `edges_walk.geojson`, `walk_shade.graphml`)

| Field | Type | Unit / range | Meaning |
|---|---|---|---|
| `u`, `v`, `key` | int | – | OSMnx edge id; the graph is bidirectional (both directions present) |
| `length` | float | m | edge length |
| `highway`, `name` | str | – | OSM tags; lists are joined with `;` |
| `shade_08` … `shade_20` | float | 0–1 | maximum over centre line and both street sides |

### Bike edges (`edges_bike.gpkg`, `edges_bike.geojson`, `bike_shade.graphml`)

All walk fields, but directed (one-way streets respected), and shade measured on the right-hand
side in the direction of travel. In addition:

| Field | Type | Unit / range | Meaning |
|---|---|---|---|
| `atrai_overtaking` | float, nullable | cm | mean overtaking distance |
| `atrai_danger_risk` | float, nullable | 0–1 | mean ATRAI Risk Index Overtaking of nearby points |
| `atrai_danger_n` | float, nullable | count | danger points mapped to the edge |
| `atrai_pm25`, `atrai_pm25_n` | float, nullable | µg/m³, count | median PM2.5, number of readings |
| `atrai_roughness` | float, nullable | 0–100 | ATRAI Normalized Roughness |
| `atrai_speed` | float, nullable | km/h | mean measured bike speed |
| `atrai_flow` | float, nullable | 0–1 | ATRAI traffic flow |
| `crit_danger`, `crit_pm`, `crit_rough` | float | 0–1, 1 = bad | normalised criteria; unmeasured edges carry the median |
| `has_danger`, `has_pm`, `has_rough`, `has_speed` | bool | – | true if the edge has its own measurement |

Bike cost used by the prototype and proposed for the backend:

```text
t      = length / v        v = atrai_speed if 5 ≤ atrai_speed ≤ 35 else 15 km/h
cost_h = t × (1 + w_heat·(1 − shade_h) + w_danger·crit_danger + w_pm·crit_pm + w_rough·crit_rough)
defaults: w_heat 1.0, w_danger 1.5, w_pm 0.5, w_rough 0.5; winter mode: use shade_h instead of (1 − shade_h)
```

### Other files

| File | Fields |
|---|---|
| `shadows.gpkg` / `data/web/shadows/shadow_HH.geojson` | one MultiPolygon per hour; `hour`, `elevation`, `azimuth` (degrees) |
| `buildings_heights.gpkg` / `buildings.geojson` | `height` (m above ground), `height_source` ∈ `lod2`, `height`, `levels`, `default` |
| `trees.gpkg` / `trees.geojson` | `source` ∈ `kataster`, `osm`; `crown_d` (m); `height` (m, estimated) |
| `data/web/meta.json` | `reference_date`, `hours`, `timezone`, `sun[]` (hour, elevation, azimuth), `stats[]`, `attribution` |
| `data/processed/live/*.parquet` | time-independent inputs for shade on request, see `pipeline/shademap/export_live.py` and ADR 0002; `bike_edges.parquet` carries `has_pm` (bool, ≥ 3 readings) and `pm25` (median µg/m³, NaN where `has_pm` is false) for the air quality layer; `green.parquet` (optional: `geometry` (Multi)Polygon, `kind` park/meadow/wood/garden, from OSM, ≥ 200 m², clipped to the city) for the green areas layer |
| `data/web/mvp/bike_graph.json` | `hours`, `nodes[[lon, lat]]`, `edges[[u, v, length_m, time_s, danger, pm, rough, flags, [shade per hour], [[lon, lat]…]]]`; flags bit 0 has_danger, 1 has_pm, 2 has_rough, 3 has_speed |

## Consequences

- Backend and frontend can start against `data/sample/` before the full data exists on their machine.
- Every consumer must show the attribution in `meta.json` (ODbL, dl-de/by-2.0, ATRAI).
- Criteria are relative ranks, not absolute risk: the UI must say so, and must show the
  coverage (`has_*`) so that unmeasured streets do not look safe.
- Large files (`shadows.gpkg` ~210 MB, GeoJSON 11–30 MB each) are not in Git; serving them to
  phones needs vector tiles later (see `docs/plan.md`).
