# Data

Every external dataset this project uses: where it comes from, its licence, the attribution
the app must show, when we fetched it and how big it is. Rules for data in this repository:
[`docs/workflow.md`](../docs/workflow.md#data).

| Folder | Content | In Git? |
|---|---|---|
| `$DATA_DIR` (default `data/raw/`) | raw downloads, written only by the fetch code in `pipeline/shademap/` | no |
| `data/interim/` | caches: clipped OSM files, parsed LoD2 (GeoParquet), city boundary | no |
| `data/processed/` | pipeline results: GeoPackage, GraphML, CSV | no |
| `data/web/` | frontend export: GeoJSON in WGS84, `meta.json`, `mvp/bike_graph.json` | no |
| `data/live-data.tar.gz` | `data/processed/live` packed for the deploy (`shademap.bundle pack`), uploaded as a release asset `data-YYYY-MM-DD` of this private repo ([deploy](../docs/workflow.md#platform-and-city-data-this-project)) | no |
| `data/sample/` | small clips (< 1 MB each) around the Marktplatz for tests, frontend and backend work | **yes** |

Regenerate everything with the commands in [`pipeline/README.md`](../pipeline/README.md).
The first run downloads about 400 MB.

## Datasets

| Dataset | Source | Licence | Attribution to show | Fetched | Size |
|---|---|---|---|---|---|
| OpenStreetMap extract, Regierungsbezirk Stuttgart (walk and bike network, buildings, trees) | <https://download.geofabrik.de/europe/germany/baden-wuerttemberg/stuttgart-regbez-latest.osm.pbf> (file of 2026-10-25) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/) | "© OpenStreetMap contributors" | 2026-10-27 | 202 MB |
| City boundary Heilbronn (OSM relation 62751) | Nominatim, <https://nominatim.openstreetmap.org> | ODbL 1.0 | "© OpenStreetMap contributors" | 2026-10-27 | < 1 MB |
| Important places (`backend/app/places.json`, 13 places, coordinates looked up once) | Nominatim, <https://nominatim.openstreetmap.org> | ODbL 1.0 | "© OpenStreetMap contributors" | 2026-10-28 | < 5 kB |
| Baumkataster Heilbronn (tree register), status 2026-01-01, EPSG:25832 | <https://opendata.heilbronn.de/dataset/baumkataster> (`SHAPE_BKA_HN20260101_EPSG25832.zip`) | [dl-de/by-2.0](https://www.govdata.de/dl-de/by-2-0) | "Baumkataster: Stadt Heilbronn, dl-de/by-2.0" | 2026-10-27 | 21 MB unzipped (1.4 MB zip) |
| 3D building model LoD2 Baden-Württemberg (CityGML 1.0), 43 tiles of 2 × 2 km | <https://opengeodata.lgl-bw.de/data/lod2/LoD2_32_E_N_2_bw.zip> (ALKIS footprints 2025-04, export 2026-02) | dl-de/by-2.0 | `Datenquelle: LGL, www.lgl-bw.de, dl-de/by-2.0` | 2026-10-27 | 152 MB |
| ATRAI sensor-bike data, campaign Heilbronn (Dec 2025 – Oct 2026): `overtaking_distance_heilbronn`, `danger_zones_heilbronn`, `bumpy_roads_heilbronn`, `speed_map_heilbronn`, `traffic_flow_heilbronn` | <https://api.atrai.bike/collections/{id}/items> (OGC API Features, no token), docs <https://data.atrai.bike/docs/built-in-datasets> | **unknown, to be confirmed** | "Radsensordaten: ATRAI (data.atrai.bike)" (until the licence is known) | 2026-10-27 | 2.5 MB (GeoParquet) |
| ATRAI raw bike readings (`osem_bike_data`, all campaigns; we keep the Heilbronn bbox, 364,575 points) | <https://api.atrai.bike/collections/osem_bike_data/items> (1.47 M points, paged; the API ignores `bbox`) | **unknown, to be confirmed** | as above | 2026-10-27 | 18 MB (GeoParquet) |

Services used at runtime (no downloaded data):

| Service | Used for | Terms |
|---|---|---|
| Valhalla, FOSSGIS server <https://valhalla1.openstreetmap.de> | turn-by-turn instructions (`trace_route`, through the backend `/api/directions` with a cache) and a comparison route (`route`, directly from the prototype) | public demo server, fair use only; attribution "Valhalla / FOSSGIS"; not for production traffic |
| OpenStreetMap tiles <https://tile.openstreetmap.org> | base map in the prototype | [tile usage policy](https://operations.osmfoundation.org/policies/tiles/); "© OpenStreetMap contributors" |
| Bright Sky <https://api.brightsky.dev> (Deutscher Wetterdienst open data: station observations and the MOSMIX forecast) | hourly weather per day for Heilbronn (`/api/weather`, cached 30 min per day) | free, no key, fair use; data licence DWD (CC BY 4.0): "Datenbasis: Deutscher Wetterdienst" |

## Schema of the main outputs

The field-level contract (names, units, value ranges) is in
[`docs/decisions/0001-data-contract.md`](../docs/decisions/0001-data-contract.md).

## Samples

`data/sample/` holds clips of about 600 m × 600 m around the Marktplatz and Kiliansplatz (GeoJSON in WGS84),
written by `uv run python -m shademap.export_sample`. The backend and the prototype fall back to
them when `data/processed/live` is missing, so the app works right after cloning:

| File | Content |
|---|---|
| `edges_bike_sample.geojson` | bike edges with `shade_08…shade_20`, `crit_*`, `has_*`, `atrai_*` |
| `edges_walk_sample.geojson` | walk edges with `shade_08…shade_20` |
| `buildings_sample.geojson` | buildings with `height`, `height_source` |
| `trees_sample.geojson` | trees with `crown_d`, `height`, `source` |
| `shadows/shadow_HH_sample.geojson` | shadow per hour, 08–20, on 15 July (frontend work; the app gets shadows from `/api/shadows`) |
| `bike_graph_sample.json` | prototype graph of the sample area (same format as `data/web/mvp/bike_graph.json`) |
| `meta.json` | hours, sun positions, attribution |
| `live/*.parquet` | the live bundle of `shademap.export_live` for the sample area, plus shadow sources up to 100 m around it (EPSG:25832, `lonlat` in WGS84); the backend loads it when `data/processed/live` is missing. At low sun, edges near the border get too little shade, because buildings further out are left out |

## Open questions

- **ATRAI licence:** the platform documentation does not state a licence. Ask the organisers
  before the data is shown publicly. Until then, show the attribution above.
