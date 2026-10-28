# Frontend Plan: React Web App (owners F1 and F2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A desktop React web app in `frontend/` with everything the prototype does, plus green zones, a time slider, German/English and light/dark/automatic theme, ready for the pitch by 2026-10-29 13:00.

**Architecture:** One `maplibre-gl` map (own hook, no wrapper library) with one component per data layer, a left planner panel, one reducer for the app state, a typed API client for the existing backend, design tokens as CSS custom properties. The prototype (`prototype/index.html`) is the reference for every behaviour and stays as the fallback.

**Tech Stack:** React 19, TypeScript 6, Vite 8, Vitest 5, oxlint, Prettier, pnpm (already in `frontend/`); new: `maplibre-gl`.

**Spec:** [`docs/frontend-plan.md`](../../frontend-plan.md), [ADR 0003](../../decisions/0003-react-frontend.md); API: [ADR 0002](../../decisions/0002-live-shade-and-api.md); backend counterpart: [`2026-10-28-backend-plan.md`](2026-10-28-backend-plan.md).

**Every task below is one GitHub issue** (title = task title, steps = acceptance cases).

| Issue | Owner | Task | Needs |
|---|---|---|---|
| F1-1 | F1 | Project base and typed API client | – |
| F2-1 | F2 | Design system, tokens and theme logic | – |
| F2-2 | F2 | App shell, state, i18n, language and theme switch | F1-1, F2-1 |
| F1-2 | F1 | Map view, base map, tile loading | F1-1, F2-1 |
| F1-3 | F1 | Layers: 3D buildings, shadows, danger spots | F1-2 |
| F2-3 | F2 | Planner: search, quick choices of important places, map click, walk/bike, winter | F2-2, F1-2 (quick choices: backend B1-5) |
| F1-4 | F1 | Route layers and sunny segments | F1-2, F2-3 |
| F2-4 | F2 | Route card and shade strip | F2-3 |
| F1-5 | F1 | Green zones: trees and green areas | F1-2, backend B1-1, B2-3 |
| F1-6 | F1 | Time slider | F1-3, F2-3 (faster with B1-3) |
| F2-5 | F2 | Directions, legend, error and empty states | F2-4, backend B1-2 |
| F1-7 | F1 | Air quality layer (PM2.5) (extra) | F1-3, backend B1-7 |
| F2-6 | F2 | Weather line and rain radar (extra) | F2-4, backend B1-6 |
| F-7 | F1 + F2 | Demo checklist, browser check, deploy | all |

## Global Constraints

- Only new runtime dependency: `maplibre-gl`. Anything else needs a reason in the PR (`AGENTS.md` §3).
- Commands: `cd frontend && pnpm test | pnpm lint | pnpm build`, `make dev` for both servers (`AGENTS.md` §2).
- Tests are unit tests of pure modules in Vitest (no network: `fetch` is stubbed with `vi.stubGlobal`); components are verified in the browser with `playwright-cli` at 1440×900 and 1280×800, light and dark.
- Tile grid as `/api/shadows`: `x = Math.floor(lon / 0.006)`, `y = Math.floor(lat / 0.004)`; layers load from zoom 15, at most 100 tiles nearest the map centre (shadows: 40), as in the prototype.
- Demo values: Hauptbahnhof `[9.2073, 49.1425]`, Pfühlpark `[9.2372, 49.1497]`, 15:00; map start view centre `[9.2193, 49.1417]` (Marktplatz), zoom 15, pitch 55.
- Base map: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, raster paint `raster-saturation: -1`, `raster-brightness-min: 0.15`, `raster-contrast: -0.15` (light); dark adds `raster-brightness-max: 0.35`. Attribution string exactly as in the prototype, plus "Grünflächen: OpenStreetMap".
- Data colours (start values from the prototype; F2 may tune them in `MASTER.md`): cool route `#0d366b`, fastest `#e8762b`, sun `#f2b705`, shadow `#2a4d8f` at 0.42, danger `#d03b3b`, green area `#9ccf8f` at 0.45, tree `#3f8f4a` at 0.7, buildings `#e4e2dc` → `#b9b6ae` by height (0–30 m).
- UI language: German default, English via switch; every visible string comes from `i18n/`. Distances and numbers formatted per language (`Intl.NumberFormat`).
- Interface style: one typeface (Geist, fallback system-ui), no shadows on resting surfaces, no gradients, no emoji, touch targets ≥ 44 px, text contrast ≥ 4.5:1, visible focus, `prefers-reduced-motion` respected.
- The prototype is not edited by these tasks.

## Review Focus

- A click away from any street: the API answers 422 "… more than 300 m from the bike network" → show the German/English text "Dieser Punkt liegt zu weit von einem Weg entfernt" / "This point is too far from a path", keep the old route off → F2-5 test `test_maps_422_to_message`.
- Moving the slider fast: answers for earlier times arrive late → only the newest answer is shown → F1-6 test `test_latest_request_wins`.
- A time when the sun is below the horizon: every route is "100 % shade" → the card says "Nachts liegt alles im Schatten" / "At night everything is in shade" and Automatisch turns dark → F2-1 test `resolveTheme("auto", -5) === "dark"`, F2-4 test `test_night_message`.
- Valhalla down (502 from `/api/directions`): the route stays, the directions area shows "Abbiegehinweise gerade nicht verfügbar" / "Directions are not available right now" → F2-5 test `test_maps_502_to_message`.
- Switching the language with a route on screen: every text changes, including directions (re-request with the new language) → F2-5 step "language switch re-requests directions".

---

### F1-1: Project base and typed API client

**Files:**

- Modify: `frontend/package.json` (add `maplibre-gl`), `frontend/src/main.tsx`, `frontend/src/App.tsx`
- Delete: `frontend/src/App.css`, `frontend/src/assets/*` (starter page)
- Create: `frontend/src/api/types.ts`, `frontend/src/api/client.ts`
- Test: `frontend/src/api/client.test.ts`

**Interfaces:**

- Produces (`api/types.ts`):
  - `type LonLat = [number, number]`; `type Mode = "bike" | "walk"`; `type Season = "summer" | "winter"`; `type Language = "de" | "en"`
  - `type Weights = { w_heat: number; w_danger: number; w_pm: number; w_rough: number }` (defaults 1.0, 1.5, 0.5, 0.5)
  - `type RouteVariant = { geojson: FeatureCollection<LineString, { shade: number; danger: number | null }>; length_m: number; time_s: number; shade: number; danger: number | null; measured_share: number | null }`
  - `type RouteResponse = { time: string; season: Season; sun: { elevation: number; azimuth: number }; fastest: RouteVariant; cool_safe: RouteVariant }`
  - `type Place = { label: string; lon: number; lat: number }`
  - `type Maneuver = { instruction: string; length_m: number }`; `type DirectionsResponse = { maneuvers: Maneuver[]; source: string }`
  - `type TileLayer = "shadows" | "buildings" | "danger" | "trees" | "green"`
- Produces (`api/client.ts`):
  - `class ApiError extends Error { status: number; detail: string }`
  - `fetchRoute(q: { from: LonLat; to: LonLat; time: string; season: Season; mode: Mode; weights?: Weights }, signal?: AbortSignal): Promise<RouteResponse>`
  - `searchPlaces(q: string, signal?: AbortSignal): Promise<Place[]>`
  - `fetchDirections(coords: LonLat[], mode: Mode, language: Language, signal?: AbortSignal): Promise<DirectionsResponse>`
  - `fetchTile(layer: TileLayer, x: number, y: number, time?: string, signal?: AbortSignal): Promise<FeatureCollection>` (shadows returns a single Feature: wrap it; `geometry: null` → empty collection)

- [ ] **Step 1: Write the failing tests**

```ts
test("fetchRoute builds the query the backend expects", async () => {
  const fetch = stubFetch(200, routeFixture);
  await fetchRoute({ from: [9.2073, 49.1425], to: [9.2372, 49.1497], time: "2026-07-15T15:00", season: "summer", mode: "walk" });
  expect(fetch.url()).toBe("/api/route?from=9.2073%2C49.1425&to=9.2372%2C49.1497&time=2026-07-15T15%3A00&season=summer&mode=walk&w_heat=1&w_danger=1.5&w_pm=0.5&w_rough=0.5");
});
test("an error response becomes ApiError with status and detail", async () => {
  stubFetch(422, { detail: "(9.26000, 49.17500) is more than 300 m from the bike network" });
  await expect(fetchRoute(q)).rejects.toMatchObject({ status: 422, detail: expect.stringContaining("300 m") });
});
test("fetchDirections posts coords, mode and language", ...);   // body {coords, mode:"bike", language:"en"}
test("fetchTile wraps a shadow Feature, null geometry gives an empty collection", ...);
```

- [ ] **Step 2: Run to verify they fail**: `cd frontend && pnpm test` → FAIL, module missing
- [ ] **Step 3: Implement** the types and the client (one internal `request<T>(url, init)` that throws `ApiError` on `!res.ok`, reading `detail` from the JSON body); replace the starter `App` with an empty `<div id="app">`; `pnpm add maplibre-gl`.
- [ ] **Step 4: Run** `pnpm test && pnpm lint && pnpm build` → all pass
- [ ] **Step 5: Commit** `feat(frontend): project base and typed API client`

---

### F2-1: Design system, tokens and theme logic

**Files:**

- Create: `design-system/cool-safe-routes/MASTER.md` (with `ui-ux-pro-max --design-system --persist`, then edited to the decisions in `docs/frontend-plan.md` "The look")
- Create: `frontend/src/styles/tokens.css` (light on `:root`, dark on `[data-theme="dark"]`), `frontend/src/styles/base.css`
- Create: `frontend/src/app/theme.ts`, `frontend/src/app/sun.ts`
- Test: `frontend/src/app/theme.test.ts`, `frontend/src/app/sun.test.ts`

**Interfaces:**

- Produces: `type ThemeSetting = "light" | "dark" | "auto"`; `resolveTheme(setting: ThemeSetting, sunElevation: number | null): "light" | "dark"` (auto: `< 0` → dark, `null` → light); `sunElevation(localTime: string, lon: number, lat: number): number` (degrees, Europe/Berlin local time, NOAA approximation); CSS tokens `--ground --surface --ink --muted --line --accent` and the data colours `--route-cool --route-fast --sun --shadow --danger --green-area --tree --building-low --building-high`.

- [ ] **Step 1: Write the failing tests**

```ts
test("auto follows the sun", () => {
  expect(resolveTheme("auto", 30)).toBe("light");
  expect(resolveTheme("auto", -5)).toBe("dark");
  expect(resolveTheme("auto", null)).toBe("light");
  expect(resolveTheme("dark", 30)).toBe("dark");
});
test("sun elevation in Heilbronn", () => {
  expect(sunElevation("2026-07-15T15:00", 9.2193, 49.1417)).toBeCloseTo(57.0, 0); // pipeline log: 57.0°
  expect(sunElevation("2026-07-15T23:30", 9.2193, 49.1417)).toBeLessThan(0);
});
```

- [ ] **Step 2: Run to verify they fail** (`pnpm test`)
- [ ] **Step 3: Implement** `theme.ts`, `sun.ts`, the tokens (both themes; every text pair ≥ 4.5:1) and `MASTER.md` (palette, type scale with at most 5 sizes, spacing scale, radius 8/6, component rules, the data colour table with meanings).
- [ ] **Step 4: Run** `pnpm test && pnpm lint` → pass
- [ ] **Step 5: Commit** `feat(frontend): design system, tokens and theme logic`

---

### F2-2: App shell, state, i18n, language and theme switch

**Files:**

- Create: `frontend/src/app/state.ts` (reducer + context), `frontend/src/app/App.tsx`, `frontend/src/app/LanguageSwitch.tsx`, `frontend/src/app/ThemeSwitch.tsx`
- Create: `frontend/src/i18n/de.ts`, `frontend/src/i18n/en.ts`, `frontend/src/i18n/index.ts`, `frontend/src/format.ts`
- Test: `frontend/src/app/state.test.ts`, `frontend/src/i18n/i18n.test.ts`, `frontend/src/format.test.ts`

**Interfaces:**

- Produces:
  - `type LayerId = "buildings" | "shadows" | "danger" | "trees" | "green"`
  - `type AppState = { start: Place | null; end: Place | null; mode: Mode; date: string /* YYYY-MM-DD */; time: string /* HH:MM */; season: Season; theme: ThemeSetting; language: Language; layers: Record<LayerId, boolean>; route: RouteResponse | null; sunElevation: number | null }`
  - `type Action = { type: "setStart" | "setEnd"; place: Place | null } | { type: "setMode"; mode: Mode } | { type: "setTime"; time: string } | { type: "setDate"; date: string } | { type: "toggleWinter" } | { type: "setTheme"; theme: ThemeSetting } | { type: "setLanguage"; language: Language } | { type: "toggleLayer"; layer: LayerId } | { type: "setRoute"; route: RouteResponse | null }`
  - `reducer(state: AppState, action: Action): AppState`; `initialState(today: string): AppState` (time "15:00", mode "bike", season "summer", theme "auto", language from `navigator.language` starting with "en" → "en", else "de", all layers on)
  - `useApp(): { state: AppState; dispatch: Dispatch<Action> }`
  - `type Messages = typeof de`; `t(language: Language, key: keyof Messages): string`
  - `formatDistance(m: number, lang: Language): string` ("2,9 km" / "2.9 km", under 1000 m "850 m"); `formatDuration(s: number, lang: Language): string` ("35 min"); `formatShare(x: number, lang: Language): string` ("83 %" / "83%")
- The shell: `<html lang>` and `data-theme` follow the state; layout = map full size, panel left 380 px wide, header in the panel with the mark, title, language and theme switch.

- [ ] **Step 1: Write the failing tests**: reducer cases (setStart, toggleWinter twice returns "summer", setRoute stores `sun.elevation` in `sunElevation`); `Object.keys(de)` equals `Object.keys(en)` and no value is empty; format cases with the exact strings above.
- [ ] **Step 2: Run to verify they fail**
- [ ] **Step 3: Implement**; switches are native `<select>` or radio groups with labels (keyboard works by default).
- [ ] **Step 4: Run tests and lint; browser check**: `make dev`, open `http://localhost:$PORT`, switch DE/EN and Hell/Dunkel/Automatisch, screenshot both themes to `.playwright-cli/`.
- [ ] **Step 5: Commit** `feat(frontend): app shell, state, German and English, theme switch`

---

### F1-2: Map view, base map, tile loading

**Files:**

- Create: `frontend/src/map/MapView.tsx`, `frontend/src/map/useMap.ts`, `frontend/src/map/tiles.ts`, `frontend/src/map/useTileLayer.ts`, `frontend/src/map/style.ts`
- Test: `frontend/src/map/tiles.test.ts`

**Interfaces:**

- Produces: `tileOf(lon: number, lat: number): { x: number; y: number }`; `visibleTiles(bounds: [number, number, number, number], center: LonLat, max: number): { x: number; y: number }[]` (sorted by distance to `center`, at most `max`); `useMap(): maplibregl.Map | null` (context); `useTileLayer(layer: TileLayer, opts: { sourceId: string; minZoom: number; max: number; time?: string }): void` (loads visible tiles on `moveend` and when `time` changes, merges them into one GeoJSON source, caches per tile key, aborts stale requests); `baseStyle(theme: "light" | "dark"): StyleSpecification`.

- [ ] **Step 1: Write the failing tests**

```ts
test("tile of Marktplatz", () => expect(tileOf(9.2193, 49.1417)).toEqual({ x: 1536, y: 12285 }));
test("visible tiles are capped and nearest first", () => {
  const t = visibleTiles([9.20, 49.13, 9.24, 49.15], [9.2193, 49.1417], 10);
  expect(t).toHaveLength(10);
  expect(t[0]).toEqual({ x: 1536, y: 12285 });
});
```

- [ ] **Step 2: Run to verify they fail**
- [ ] **Step 3: Implement**; register `moveend` only after `load` (the prototype crashed before #15); switching the theme calls `setStyle` and re-adds the data layers (or switches the raster paint only: prefer the paint switch, no reload).
- [ ] **Step 4: Run tests and lint; browser check**: the map shows at the start view, pans and zooms, no console errors, light and dark.
- [ ] **Step 5: Commit** `feat(frontend): map view and tile loading`

---

### F1-3: Layers: 3D buildings, shadows, danger spots

**Files:**

- Create: `frontend/src/map/layers/Buildings.tsx`, `Shadows.tsx`, `Danger.tsx`

**Interfaces:**

- Consumes: `useTileLayer`, `AppState.layers`, `AppState.date`/`time` (shadows only, as `"YYYY-MM-DDTHH:MM"`).
- Produces: layers with ids `buildings` (fill-extrusion on `height`/`min_height`), `shadows` (fill), `danger` (line, width 4, opacity 0.55); each hidden when its `layers` flag is off.

- [ ] **Step 1: Browser check first (expected to fail)**: at the start view, no buildings, shadows or danger lines yet.
- [ ] **Step 2: Implement** the three components (paint values from Global Constraints).
- [ ] **Step 3: Browser check**: at Marktplatz zoom 16 the three layers show; network tab shows `/api/buildings`, `/api/danger`, `/api/shadows` per tile and no `/data/web` request; changing the time reloads only shadows; toggling each layer hides it; no console errors.
- [ ] **Step 4: Commit** `feat(frontend): 3D buildings, shadows and danger layers`

---

### F2-3: Planner: search, map click, walk/bike, winter

**Files:**

- Create: `frontend/src/planner/PlaceSearch.tsx`, `ModeSwitch.tsx`, `WinterToggle.tsx`, `useRoute.ts`
- Test: `frontend/src/planner/useRoute.test.ts` (logic extracted into `routeRequest(state): RouteQuery | null`)

**Interfaces:**

- Produces: `routeRequest(state: AppState): Parameters<typeof fetchRoute>[0] | null` (null until start and end are set); `useRoute()` fetches when the request changes, aborts the previous one, dispatches `setRoute`; a map click sets start, then end, then starts over (as in the prototype); search runs on submit only (Nominatim policy), shows up to 5 hits.
- Consumes (once backend B1-5 is merged): `GET /api/places` → quick choices under each search field (the important places by category, names in the chosen language); picking one sets start or end without a search. Add `fetchPlaces(): Promise<NamedPlace[]>` to `api/client.ts` with `type NamedPlace = { id: string; name: Record<Language, string>; category: string; lon: number; lat: number }`.

- [ ] **Step 1: Write the failing tests**: `routeRequest` is null without end; builds `time` as `date + "T" + time`; carries mode and season.
- [ ] **Step 2: Run to verify they fail**
- [ ] **Step 3: Implement**
- [ ] **Step 4: Browser check**: search "Hauptbahnhof" and "Pfühlpark", or click twice; switch walk/bike and winter: a new route request each time; empty search shows "Kein Ort gefunden" / "No place found".
- [ ] **Step 5: Commit** `feat(frontend): planner with search, map click, walk and bike`

---

### F1-4: Route layers and sunny segments

**Files:**

- Create: `frontend/src/map/layers/Routes.tsx`

**Interfaces:**

- Consumes: `AppState.route`, `AppState.season`.
- Produces: layers `route-fast` (width 4), `route-cool` (width 5.5), `route-sunny` (cool route features with `shade < 0.3` in summer, `> 0.7` in winter; dashed `[1, 2]`, width 3); the map fits both routes once per new start/end.

- [ ] **Step 1: Browser check first (fails)**: a route in state but nothing drawn.
- [ ] **Step 2: Implement**
- [ ] **Step 3: Browser check**: demo route shows both lines and yellow sunny parts; winter flips the highlighted parts.
- [ ] **Step 4: Commit** `feat(frontend): route layers with sunny segments`

---

### F2-4: Route card and shade strip

**Files:**

- Create: `frontend/src/planner/RouteCard.tsx`, `frontend/src/planner/ShadeStrip.tsx`, `frontend/src/planner/shadeSegments.ts`
- Test: `frontend/src/planner/shadeSegments.test.ts`, `frontend/src/planner/RouteCard.test.ts` (pure helper `cardModel(route, lang)`)

**Interfaces:**

- Produces: `shadeSegments(fc: RouteVariant["geojson"]): { kind: "shade" | "half" | "sun"; fromM: number; toM: number }[]` (shade ≥ 0.7, sun < 0.3, otherwise half; lengths from the line geometry; adjacent segments of one kind merged); `cardModel(route: RouteResponse, lang: Language)` → rows for both routes (length, time, shade %, danger or "–" for walk) and the finding line "+{min} min für {pp} Prozentpunkte mehr Schatten" / "+{min} min for {pp} points more shade" (negative minutes: "{min} min schneller und …").

- [ ] **Step 1: Write the failing tests**: three features (shade 0.9 for 100 m, 0.8 for 50 m, 0.1 for 30 m) → `[{shade, 0, 150}, {sun, 150, 180}]`; `cardModel` with fastest 2800 m/2016 s/0.32 and cool 2940 m/2118 s/0.56 → finding "+2 min für 24 Prozentpunkte mehr Schatten"; `test_night_message`: `sun.elevation < 0` → finding "Nachts liegt alles im Schatten".
- [ ] **Step 2: Run to verify they fail**
- [ ] **Step 3: Implement**; the strip is an SVG bar, one rect per segment in the data colours, with an accessible text summary ("56 % Schatten, 3 sonnige Abschnitte").
- [ ] **Step 4: Run tests and lint; browser check** with the demo route in both languages.
- [ ] **Step 5: Commit** `feat(frontend): route card with the finding and the shade strip`

---

### F1-5: Green zones: trees and green areas

**Files:**

- Create: `frontend/src/map/layers/Green.tsx`, `frontend/src/map/layers/Trees.tsx`

**Interfaces:**

- Consumes: `fetchTile("green" | "trees", …)` (backend B2-3, B1-1); `AppState.layers.green`, `.trees`.
- Also: labels for the important places (`/api/places`, backend B1-5) as a `symbol` layer from zoom 14, names in the chosen language.
- Produces: layer `green` (fill, below shadows and buildings), layer `trees` (circle; radius = crown diameter / 2 in metres converted to pixels with a zoom-interpolated expression, from zoom 15).

- [ ] **Step 1: Browser check first (fails)**: Pfühlpark has no green.
- [ ] **Step 2: Implement**; layer order bottom to top: base map, green, shadows, trees, danger, buildings, routes.
- [ ] **Step 3: Browser check**: Pfühlpark green, tree crowns along the Allee; both toggle; dark theme still readable.
- [ ] **Step 4: Commit** `feat(frontend): green areas and trees on the map`

---

### F1-6: Time slider

**Files:**

- Create: `frontend/src/planner/TimeControl.tsx`, `frontend/src/planner/timeSlots.ts`, `frontend/src/latest.ts`
- Test: `frontend/src/planner/timeSlots.test.ts`, `frontend/src/latest.test.ts`

**Interfaces:**

- Produces: `timeSlots(): string[]` (06:00 … 21:00, every 15 min); `latest<T>(): (p: Promise<T>) => Promise<T | typeof STALE>` (only the newest promise resolves to its value); TimeControl = date input + native range input (`aria-valuetext` "15:30 Uhr" / "3:30 pm"); `input` updates the time for shadows immediately, the route request waits for `change` (release) plus 300 ms.

- [ ] **Step 1: Write the failing tests**: `timeSlots()` has 61 entries, first "06:00", last "21:00", contains "15:00"; `test_latest_request_wins`: two promises resolved in reverse order → the first yields `STALE`.
- [ ] **Step 2: Run to verify they fail**
- [ ] **Step 3: Implement**; prefetch the shadow tiles of the neighbouring slots (±15 min) after the current ones loaded.
- [ ] **Step 4: Browser check**: drag from 06:00 to 21:00: shadows follow, the route updates after release, at 21:00 in October Automatisch turns dark.
- [ ] **Step 5: Commit** `feat(frontend): time slider for shadows and routes`

---

### F2-5: Directions, legend, error and empty states

**Files:**

- Create: `frontend/src/planner/Directions.tsx`, `frontend/src/app/Legend.tsx`, `frontend/src/errors.ts`
- Test: `frontend/src/errors.test.ts`

**Interfaces:**

- Consumes: `fetchDirections(coords, mode, language)` (backend B1-2 for English), `ApiError`.
- Produces: `messageFor(error: unknown, lang: Language): string` mapping 422 "more than 300 m" → too far from a path, 404 → "Keine Verbindung gefunden" / "No connection found", 503 → "Daten werden geladen, bitte später erneut" / "Data not available yet, please try again later", 502 → directions not available, anything else → generic; Legend lists every data colour with its meaning and the layer switch.

- [ ] **Step 1: Write the failing tests**: `test_maps_422_to_message`, `test_maps_502_to_message`, 404, 503, unknown, in both languages.
- [ ] **Step 2: Run to verify they fail**
- [ ] **Step 3: Implement**; directions re-requested when the route or the language changes; instructions are text nodes (no `innerHTML`); the list area has `aria-live="polite"`.
- [ ] **Step 4: Browser check**: demo route shows directions in DE and EN; with the backend's `VALHALLA_URL=http://127.0.0.1:9` the route stays and the message shows; a click in the Neckar shows the "too far" message.
- [ ] **Step 5: Commit** `feat(frontend): directions, legend and error messages`

---


### F1-7: Air quality layer (PM2.5) (extra)

**Extra:** start only when F1-1 to F1-6 work.

**Files:**

- Create: `frontend/src/map/layers/Air.tsx`
- Modify: `frontend/src/api/types.ts` (`TileLayer` gains `"air"`), `frontend/src/app/state.ts` (`LayerId` gains `"air"`, default off), `frontend/src/app/Legend.tsx`, `frontend/src/i18n/de.ts`, `en.ts`

**Interfaces:**

- Consumes: `fetchTile("air", x, y)` (backend B1-7), properties `pm_rank`, `pm25`.
- Produces: layer `air` (line, width 4, colour interpolated on `pm_rank`: 0 `#4c9a8a` (clean), 0.5 `#e3c35a`, 1 `#8e3b8e` (most dust); opacity 0.8), off by default so it does not compete with the route; a click or hover shows "Feinstaub PM2.5: 14,2 µg/m³ (gemessen von Sensor-Rädern)" / "Fine dust PM2.5: 14.2 µg/m³ (measured by sensor bikes)".
- Legend entry: "Feinstaub (PM2.5), relativ zu anderen gemessenen Straßen" / "Fine dust (PM2.5), relative to other measured streets", and that only streets ridden by the sensor bikes have values. The colours must not reuse the danger red or the route colours.

- [ ] **Step 1: Browser check first (fails)**: no air layer in the legend.
- [ ] **Step 2: Implement** the layer, the legend entry and the texts in both languages.
- [ ] **Step 3: Browser check**: switch the layer on at the Allee: measured streets coloured, unmeasured streets not; the popup shows µg/m³ in the chosen language; light and dark readable.
- [ ] **Step 4: Commit** `feat(frontend): air quality layer from the sensor bikes`

### F2-6: Weather line and rain radar (extra)

**Extra:** start only when F2-1 to F2-5 work. Ask the team first which part they want: the
weather line is small; the rain radar is a second external service.

**Files:**

- Create: `frontend/src/planner/WeatherLine.tsx`, `frontend/src/planner/weatherText.ts`; optional `frontend/src/map/layers/RainRadar.tsx`
- Modify: `frontend/src/api/client.ts` (`fetchWeather(time: string): Promise<Weather>`), `frontend/src/api/types.ts`
- Test: `frontend/src/planner/weatherText.test.ts`

**Interfaces:**

- Consumes: `GET /api/weather?time=…` (backend B1-6).
- Produces: `type Weather = { time: string; cloud_cover: number; precipitation_mm: number; precipitation_probability: number; rain_from: string | null; source: string }`; `weatherText(w: Weather, lang: Language): string`:
  - rain at the time (≥ 0.2 mm or ≥ 50 %): "Regen erwartet – Schatten spielt gerade kaum eine Rolle" / "Rain expected – shade hardly matters right now"
  - `rain_from` set: "Regen ab {HH:MM}" / "Rain from {h:mm a}"
  - cloud cover ≥ 80 %: "Bedeckt – wenig direkte Sonne" / "Overcast – little direct sun"
  - else: "Sonnig, {cloud} % Wolken" / "Sunny, {cloud}% cloud"
- The line sits above the route card and follows the time slider; 404 (no forecast for that day) hides it quietly.
- Optional rain radar layer: RainViewer raster tiles (`https://api.rainviewer.com/public/weather-maps.json` gives the newest frame path), only for "now", toggle in the legend, attribution "Radar: RainViewer". Check its terms of use before the pitch and list it in `data/README.md`.

- [ ] **Step 1: Write the failing tests** for the four `weatherText` cases in both languages.
- [ ] **Step 2: Run to verify they fail**
- [ ] **Step 3: Implement** the line (and the radar layer if the team wants it).
- [ ] **Step 4: Browser check**: today's forecast shows; moving the slider changes the line; with the backend's weather down the line disappears and nothing else breaks.
- [ ] **Step 5: Commit** `feat(frontend): weather line for the chosen time`

---

### F-7: Demo checklist, browser check, deploy

**Files:** none new; `Dockerfile` already serves `frontend/dist` at `/`, the prototype stays at `/prototype/`.

- [ ] **Step 1**: `make test`, `make lint`, `make build` → all pass.
- [ ] **Step 2**: Run the demo checklist in [`docs/frontend-plan.md`](../../frontend-plan.md#demo-checklist-react-replaces-the-prototype) on `make dev` with the full data, at 1440×900 and 1280×800, light and dark, DE and EN; screenshots to `.playwright-cli/`.
- [ ] **Step 3**: `web-design-guidelines` review and the `taste-skill` look-and-fix loop (`inspect.mjs --app`) on the final screens; fix every FAIL.
- [ ] **Step 4**: `make image` builds; the container serves `/` (React) and `/prototype/`.
- [ ] **Step 5**: Fresh review, PRs merged to `dev`; the lead decides React or prototype for the pitch at 12:00.
