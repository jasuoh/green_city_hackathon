# 0002 – Shade on request for any date and time; route, shadow and search API

- **Date:** 2026-10-27
- **Status:** accepted (team agreement, 2026-10-27)
- **Deciders:** data owner (pipeline), backend owner, frontend owner

## Context

The pipeline computes shade for the whole city on one reference day (15 July, 08–20 h) and
exports it as GeoJSON (11–18 MB per hour). That takes about 10 minutes per run, fixes the date,
and is too heavy for phones. `docs/plan.md` (work package 11) planned "any date and time" via a
precomputed grid of sun positions.

A measurement showed that the shadow geometry is fast when it is limited to one area: shade for
all bike edges in a 4 × 4 km box takes about 1.3 s for any sun position, and the shadow polygons
of one 450 m tile take 0.2–0.8 s. The result for the reference day matches `edges_bike.gpkg` on
34,982 of 34,986 edges within 0.01 (the rest come from OSM tag order, see below).

## Decision

1. **Shade is computed on request** for the area of a route or a map tile, for any date and
   time. The pipeline only prepares the time-independent inputs once:
   `python -m shademap.export_live` (part of `make data`) writes `data/processed/live/`
   (LoD2 faces, other buildings, trees, bike and walk edges and their sample points; see the
   module docstring). The shadow geometry stays in one place: `pipeline/shademap/live.py` on top of
   `shadows.py`. The backend imports it from the pipeline folder (`backend/app/shade.py`), so
   the backend needs numpy, pandas, pvlib, pyarrow, pyproj and shapely, but not osmnx.
2. **API** (backend, all times local Europe/Berlin, `YYYY-MM-DDTHH:MM`):

   ```text
   GET /api/route?from=lon,lat&to=lon,lat&time=…&mode=bike|walk&season=summer|winter&w_heat&w_danger&w_pm&w_rough
       → { time, mode, season, sun{elevation, azimuth}, area,
           fastest:   {geojson (one feature per edge: shade, danger), length_m, time_s, shade, danger, measured_share},
           cool_safe: {…} }
       mode defaults to bike. walk: 5 km/h, both directions of every way, shade as the maximum
       over centre line and both street sides; no ATRAI data, so danger and measured_share are
       null and only w_heat counts.
       422 bad input or start/destination > 300 m from the network, 404 no connection,
       503 live data missing (walk: walk_*.parquet missing, bike still works);
       answers cached in memory per request (last 512, errors not cached), for the time slider
   GET /api/shadows/{x}/{y}?time=…   tile x = floor(lon / 0.006), y = floor(lat / 0.004)
       → GeoJSON Feature (shadow, geometry null if none; whole tile at night), cached in memory
   GET /api/buildings/{x}/{y}         same grid; buildings whose centre lies in the tile, not clipped
       → GeoJSON FeatureCollection {height, min_height} in m; LoD2 as one polygon per roof face
   GET /api/danger/{x}/{y}            same grid; ATRAI danger spots (crit_danger >= 0.5), clipped
       → GeoJSON FeatureCollection {crit_danger}
   GET /api/trees/{x}/{y}             same grid; trees (tree register + OSM) standing in the tile
       → GeoJSON FeatureCollection of Points {crown_d, height} in m
   GET /api/air/{x}/{y}               same grid; bike streets with ATRAI PM2.5 readings, clipped
       → GeoJSON FeatureCollection {pm_rank (0..1 among measured streets, 1 = most dust), pm25 (µg/m³)};
       unmeasured streets left out; live data without has_pm/pm25 gives empty tiles
   GET /api/green/{x}/{y}             same grid; OSM green areas (parks, meadows, woods, gardens), clipped
       → GeoJSON FeatureCollection of (Multi)Polygons {kind: park|meadow|wood|garden};
       live data without green.parquet gives empty tiles
       buildings, danger, trees, air, green: empty if none, 503 live data missing, cached per tile
   GET /api/geocode?q=…               → [{label, lon, lat}], at most 5, Heilbronn only
   GET /api/places?category=…        → [{id, name: {de, en}, category, lon, lat}], curated important places
       (category: transport|city|education|park|culture|event, optional; 422 otherwise)
   GET /api/weather?date=YYYY-MM-DD   → {date, source, attribution, hours: [{time "HH:MM" (local, repeats on
       the night the clocks go back), timestamp (ISO with offset), temperature_c, cloud_cover %,
       precipitation_mm, precipitation_probability %, sunshine_min, wind_speed_kmh, wind_direction °,
       condition, icon, observed}]}; every value except time, timestamp, icon and observed may be null
       (measured hours have no probability); Bright Sky (DWD), one point (Marktplatz), cached per day
       for 30 min; dates 2010-01-01 to today + 10 days, else 404; 422 bad date, 502 Bright Sky down
       hours lists only the hours Bright Sky has: the last forecast day may end early (e.g. 18 h)
   POST /api/directions {coords: [[lon, lat], …] (2–5000 points in Heilbronn), mode: bike|walk,
                         language: de|en (default de)}
       → {maneuvers: [{instruction (in that language), length_m}], source}
       422 bad input, 502 Valhalla down, slow (5 s timeout per network step) or no match;
       cached per shape, mode and language
   ```

   The route may only use edges in the box around start and destination (margin
   max(400 m, 0.3 × distance)). The cost function is the one of ADR 0001.
3. **Address search** goes through the backend to Nominatim (OpenStreetMap), following its usage
   policy: identifying User-Agent, at most one request per second, cached, results limited to
   the Heilbronn view box, and no search-as-you-type (the UI searches on submit).
   **Directions** go through the backend to the public Valhalla server (`trace_route`, #11):
   the route shape is filled to points about 15 m apart, requests are spaced at least 0.2 s
   apart, answers are cached, and the UI hides the instructions with a short notice when
   Valhalla fails; the route does not depend on it.
4. The prototype uses this API and is served by the backend in dev
   (<http://localhost:8000/prototype/>).

## Consequences

- The date is no longer fixed; "deliberately later: arbitrary dates" in `docs/plan.md` is done
  for the bike and the walk network (`mode=walk`, added 2026-10-28).
- A route request takes about 1–3 s on a laptop; shadow tiles are computed in parallel by the
  server's thread pool and cached per tile and time.
- `edges.sample_lines` samples by the first OSM `highway` tag, and osmnx joins merged tags in no
  fixed order. `export_live` therefore reads the tags from `edges_bike.gpkg`, so live shade
  matches the pipeline run it was exported with.
- The prototype no longer needs `data/web/`: shadows, buildings and the danger layer come as
  tiles of the visible area from the API (#7), gzipped (a dense city-centre building tile is
  about 30 kB).
- Nominatim is a public service with a strict usage policy: a public deployment with real users
  needs its own geocoder or a paid provider.
