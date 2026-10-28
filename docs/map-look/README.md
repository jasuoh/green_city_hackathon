# Base map options for issue #74

Same view, same data on top (green areas and water from `/api/green`, both routes Hbf → Pfühlpark,
walk, 2026-07-15 15:00), nine base maps, light and dark, overview (zoom 14.6) and close-up
(zoom 16.6, Marktplatz):

1. today: OSM raster in grey
2. CARTO Positron / Dark Matter (raster)
3. CARTO without labels (raster)
4. OpenFreeMap Positron / Dark (vector)
5. OpenFreeMap Bright (vector)
6. OpenFreeMap Liberty (vector, 3D buildings)
7. Protomaps light / dark (vector, PMTiles)
8. Protomaps grayscale / black (vector, PMTiles)
9. own minimal style: OpenFreeMap Positron/Dark without POIs, house numbers and shields, in our tokens

`compare.html` renders one option: serve this folder next to `green.json` and `route.json` (saved
from the API) and open `compare.html?opt=own&theme=light&z=14.6`. Protomaps needs CORS headers for
`build.protomaps.com` (the screenshots routed it through Playwright). Rendered 2026-10-28.
