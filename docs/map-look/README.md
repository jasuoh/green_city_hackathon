# Base map options for issue #74

**Seven options in 2D** (`sheet-*.jpg`): same view, same data on top (green areas and water from
`/api/green`, both routes Hbf → Pfühlpark, walk, 2026-07-15 15:00), light and dark, overview
(zoom 14.6) and close-up (zoom 16.6, Marktplatz):

1. today: OSM raster in grey
2. OpenFreeMap Positron / Dark (vector)
3. OpenFreeMap Bright (vector)
4. OpenFreeMap Liberty (vector, 3D buildings)
5. Protomaps light / dark (vector, PMTiles)
6. Protomaps grayscale / black (vector, PMTiles)
7. own minimal style: OpenFreeMap Positron/Dark without POIs, house numbers and shields, in our tokens

CARTO Positron / Dark Matter was also tried and left out: its tiles now only show an
"API KEY REQUIRED" watermark without a key.

**The three candidates in the real app, 2D and 3D** (`app-*.jpg`): `zscekic/frontend` with the
low-poly 3D trees (#64), 3D buildings, shadows, danger and routes, base map swapped locally
(not committed): 1 today, 2 OpenFreeMap Positron/Dark, 3 own minimal style. 3D: Neckar near the
Kurt-Schumacher-Platz, zoom 17.1, pitch 62°, bearing 75°.

`compare.html` renders one 2D option: serve this folder next to `green.json` and `route.json`
(saved from the API) and open `compare.html?opt=own&theme=light&z=14.6`. Protomaps needs CORS
headers for `build.protomaps.com` (the screenshots routed it through Playwright). Rendered 2026-10-28.
