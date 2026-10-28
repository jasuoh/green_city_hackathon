# Plan: React web app until the deadline

Status 2026-10-28, after #15, #16, #17 and #18 are on `dev`. Decision: [ADR 0003](decisions/0003-react-frontend.md).
Team for this plan: **two people frontend (F1, F2) and two people backend/data (B1, B2)**.
Deadline: **Thursday 2026-10-29, 13:00**. Issues stay the task list; this file explains the target,
the look, who builds what and in which order.

## Goal

A **desktop web app in React** (`frontend/`) that does everything the prototype does today, looks
calm and clear, and shows the city's green: a **colourful map with a minimalistic interface**,
in **German and English**, with **light and dark mode**. The phone layout follows once desktop works.

The prototype (`prototype/`) stays untouched and running as the fallback for the pitch until React
passes the [demo checklist](#demo-checklist-react-replaces-the-prototype).

## Decisions

| Topic | Decision |
|---|---|
| Framework | React 19 + TypeScript + Vite in `frontend/` (already set up: Vitest, oxlint, Prettier, `/api` proxy) |
| Map | `maplibre-gl` directly, wrapped in our own hook; no React map wrapper |
| Styling | Plain CSS with tokens (CSS custom properties) from the design system; no Tailwind |
| Target | Desktop first (1280–1920 px wide); phone afterwards |
| Features | Everything the prototype has (see [scope](#scope)), plus green zones, time slider, language and theme switch |
| Language | German (default) and English, switchable; all texts in one file per language |
| Theme | Light and dark: a manual switch, plus "automatic" that follows the chosen time (see [theme](#light-dark-and-the-time-of-day)) |
| Backend API | Unchanged where it exists ([ADR 0002](decisions/0002-live-shade-and-api.md)); new: trees and green areas per tile |

## Scope

**In (by priority; cut from the bottom if time runs out):**

1. Map with the grey base map, **3D buildings** (LoD2), **live shadows** for date and time
2. Start and destination by **address search** and **map click**; **walk / bike**
3. **Both routes**: fastest and cool & safe, with length, time, shade % and danger (bike); sunny
   segments highlighted
4. **Green zones**: trees at their real crown size, parks, meadows and woods
5. **Time slider** 06:00–21:00 in 15-minute steps (#10), plus date; **winter mode**
6. **Danger spots** (ATRAI) as a layer
7. **Turn-by-turn directions** (German or English, from `/api/directions`)
8. **Language switch** DE/EN, **theme switch** light/dark/automatic, **legend** and layer switches
9. **Shade strip**: the cool & safe route as a bar of shade, half shade and sun from start to destination
10. **Important places** as quick choices (Hauptbahnhof, Rathaus, Hochschule, …) and map labels
11. **Extra: weather** for the chosen time (clouds, rain, "Regen ab 16:00"), optional rain radar
12. **Extra: air quality** layer: fine dust (PM2.5) measured by the sensor bikes, on about 4,800 streets

**Out until the deadline:** GPS navigation and the walking simulation (stay in the prototype, #17),
the phone layout (next step), user accounts, saved routes.

## The look: colourful map, minimalistic interface

**Principle: the interface is calm, the map carries the colour, and every colour means something.**

- **Interface:** one light panel on the left (about 380 px), one typeface, few sizes, no shadows,
  no gradients, no decorative icons. Buttons in ink (near-black), one primary action per view.
  Space and one tone step separate areas, not lines and boxes.
- **Map colours (data colours):**

  | Colour | Meaning | Layer |
  |---|---|---|
  | Light green, low opacity | Parks, meadows, woods | `green` (fill) |
  | Darker green, circles at real crown size | Trees (43,854 from the tree register and OSM) | `trees` (circle) |
  | Blue, transparent | Shadow at the chosen time | `shadow` |
  | Deep blue, thick line | Cool & safe route | `route-cool` |
  | Orange line | Fastest route | `route-fast` |
  | Yellow segments on the route | Sunny parts of the cool & safe route | `route-sunny` |
  | Red | Danger spots (bike) | `danger` |
  | White/light grey extrusions | 3D buildings: they give shape and stay out of the way | `buildings` |

- **Legend:** shows exactly these colours with one line each, and the switch for each layer.
- **Typeface:** one sans-serif (proposal: Geist, or system-ui as fallback); numbers with tabular figures.
- **Contrast:** every text at least 4.5:1, in both themes. Colour is never the only signal:
  the legend names every colour, and the route card states shade in %.
- **Design system:** the frontend owner (F2) writes `design-system/cool-safe-routes/MASTER.md`
  first (colours for both themes, type, spacing, components, rules). Both frontend people build
  only with its tokens. Tools: `ui-ux-pro-max` for the base, `taste-skill` for direction and the
  look-and-fix loop, `web-design-guidelines` for review ([`docs/workflow.md`](workflow.md#ui-work-and-the-design-system)).

## Light, dark and the time of day

- A switch with three states: **Hell**, **Dunkel**, **Automatisch** (default).
- **Automatisch** follows the time chosen in the app, not the clock: when the sun is below the
  horizon at the chosen date and time (`sun.elevation < 0` from `/api/route`, or computed in the
  browser), the map and the interface turn dark. Moving the time slider into the evening is then
  a visible moment in the pitch.
- Both themes use the same data colours, tuned for contrast on their ground.
- The base map needs a dark variant (a dark raster style or a dimmed grey OSM raster).

## Architecture

```text
frontend/src/
  api/          typed client per endpoint: route, shadows, buildings, danger, trees, green,
                directions, geocode, health; one place for errors and timeouts
  map/          MapView (maplibre-gl hook) and one component per layer:
                Buildings, Shadows, Trees, Green, Danger, Routes
  planner/      PlaceSearch, ModeSwitch, TimeControl (date + slider), RouteCard, ShadeStrip,
                Directions, WinterToggle
  app/          layout, LanguageSwitch, ThemeSwitch, Legend, state (one store for start,
                destination, mode, time, season, theme, language)
  i18n/         de.json, en.json and a small t() helper (no extra library)
  styles/       tokens.css (from MASTER.md, light + dark), base.css
```

- **State:** one React context (or `useReducer`) for the planner state; the map reads from it.
  No extra state library.
- **Tiles:** shadows, buildings, danger, trees and green areas all use the same grid as
  `/api/shadows` (x = floor(lon / 0.006), y = floor(lat / 0.004)); one shared helper loads the
  visible tiles (port from the prototype).
- **Dev:** `make dev` starts both (frontend on `PORT`, backend on `API_PORT`, Vite proxies `/api`).
- **Deploy:** the `Dockerfile` already serves `frontend/dist` from the backend at `/`.

### New backend endpoints

Same pattern as `/api/buildings` (#15): per tile, cached, an empty tile gives an empty
FeatureCollection, sample mode works the same.

```text
GET /api/trees/{x}/{y}  → GeoJSON points {crown_d (m), height (m)}; from the live trees.parquet
GET /api/green/{x}/{y}  → GeoJSON polygons {kind: park | meadow | wood | garden}; needs a pipeline export
```

`ADR 0002` gets both endpoints in the same PR (API contract).

## Work packages and owners

The detailed, step-by-step plans (one GitHub issue per task, with files, interfaces and tests):

- **Frontend (F1 map, F2 interface and design):** [`superpowers/plans/2026-10-28-frontend-plan.md`](superpowers/plans/2026-10-28-frontend-plan.md)
- **Backend (B1 API, B2 green areas and deploy):** [`superpowers/plans/2026-10-28-backend-plan.md`](superpowers/plans/2026-10-28-backend-plan.md)

| Issue | Owner | Task | Needs |
|---|---|---|---|
| F1-1 | F1 | Project base and typed API client | – |
| F1-2 | F1 | Map view, base map, tile loading | F1-1, F2-1 |
| F1-3 | F1 | Layers: 3D buildings, shadows, danger spots | F1-2 |
| F1-4 | F1 | Route layers and sunny segments | F1-2, F2-3 |
| F1-5 | F1 | Green zones: trees, green areas, place labels | F1-2, B1-1, B2-3, B1-5 |
| F1-6 | F1 | Time slider | F1-3, F2-3 (faster with B1-3) |
| F2-1 | F2 | Design system, tokens and theme logic | – |
| F2-2 | F2 | App shell, state, German/English, theme switch | F1-1, F2-1 |
| F2-3 | F2 | Planner: search, important places, map click, walk/bike, winter | F2-2, F1-2, B1-5 |
| F2-4 | F2 | Route card and shade strip | F2-3 |
| F2-5 | F2 | Directions, legend, error and empty states | F2-4, B1-2 |
| F1-7 | F1 | Air quality layer (PM2.5) (extra) | F1-3, B1-7 |
| F2-6 | F2 | Weather line and rain radar (extra) | F2-4, B1-6 |
| F-7 | F1 + F2 | Demo checklist, browser check, deploy | all |
| B1-1 | B1 | Trees per tile `/api/trees/{x}/{y}` | – |
| B1-2 | B1 | Directions in German or English | – |
| B1-3 | B1 | Route cache for the time slider | – |
| B1-4 | B1 | Support for the frontend (ongoing) | – |
| B1-5 | B1 | Important places `/api/places` (Rathaus, Hochschule, Hauptbahnhof, …) | – |
| B1-6 | B1 | Weather forecast `/api/weather` (extra) | B1-1 to B1-5 |
| B1-7 | B1 | Air quality (PM2.5) per tile `/api/air/{x}/{y}` (extra) | B1-1 to B1-5 |
| B2-1 | B2 | Extract the green areas from OSM | – |
| B2-2 | B2 | Green areas in the committed sample | B2-1 |
| B2-3 | B2 | Green areas per tile `/api/green/{x}/{y}` | B2-1, B1-1 merged |
| B2-4 | B2 | Deploy with the full data (#6), evaluation for the pitch | ATRAI licence answer |

**Who is who:** fill in the names (and in `IDEA.md`, "Shared contracts and owners"):
F1 = …, F2 = …, B1 = …, B2 = …. F2 owns the design system, B1 the API contract (ADR 0002).

## Timeline

| When | F1 (map) | F2 (UI, design) | B1 (API) | B2 (data, deploy) |
|---|---|---|---|---|
| Today, first 2 h | F1-1 base, API client | F2-1 design system | B1-1 trees, B1-5 places | B2-1 green areas extract |
| Today, afternoon | F1-2 map, F1-3 layers | F2-2 shell, F2-3 planner | B1-2 directions EN, B1-3 route cache | B2-2 sample, B2-3 endpoint |
| Today, evening | F1-4 routes, F1-5 green zones, F1-6 slider | F2-4 route card, F2-5 directions, legend | B1-4 support, reviews | B2-4 deploy |
| Tomorrow until 10:00 | fixes, performance | polish, accessibility | reviews | B2-4 evaluation |
| 10:00–12:00 | together: F-7 demo checklist, browser check, reviews, merge to `dev`, deploy | | | |
| 12:00–13:00 | buffer; decide React or prototype for the pitch | | | |

## Demo checklist: React replaces the prototype

React goes into the pitch only if all of these pass on the deployed URL, on a laptop:

1. The page loads in a few seconds; map with 3D buildings, shadows, trees and parks.
2. Search "Hauptbahnhof" → "Pfühlpark", or click on the map.
3. Walk and bike: both routes with length, time, shade %, and danger for bike.
4. Time slider: shadows move; the route updates; at night the theme turns dark (Automatisch).
5. Winter mode: the route looks for sun.
6. Directions in the chosen language.
7. Language switch DE/EN changes every text.
8. Theme switch Hell/Dunkel/Automatisch.
9. Legend explains every map colour; no console errors.

Otherwise the pitch uses the prototype, which already passes steps 1–6 for its features.

## How we work

- One issue per package, claimed as in `AGENTS.md` (branch per issue from `dev`, small PRs to `dev`).
- UI PRs: `web-design-guidelines` review and a browser check (`playwright-cli`) as evidence.
- Every PR gets a fresh review before merge; CI must be green.
- F1 and F2 touch different folders (`map/` vs `planner/`, `app/`); shared files (`tokens.css`,
  `api/`, the store) have one owner each: tokens F2, `api/` F1, store F2.

## Risks

| Risk | Plan |
|---|---|
| React is not at prototype level by 12:00 tomorrow | Pitch with the prototype; React is shown as "next step" |
| Green areas need pipeline work that takes longer | Trees first (data exists); parks follow |
| Slider is slow (a route takes about 2 s per time step) | Route cache (B1-2), shadows while dragging, route only on release |
| Dark base map is missing | Dim the grey OSM raster in dark mode |
| Deploy blocked by the open ATRAI licence | Ask the organisers today; without an answer, deploy without the danger layer |
| Two people edit the same files | Folder ownership above; small PRs; merge often |

## Open questions

1. Names for F1, F2, B1, B2.
2. Is 13:00 tomorrow the feature freeze or the pitch itself? (`IDEA.md` still says freeze tonight,
   pitch on 2026-10-29.)
3. Which base map for dark mode?
4. The ATRAI licence: who asks the organisers, and by when?
