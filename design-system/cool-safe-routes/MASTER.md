# Design system: Cool & Safe Routes Heilbronn

The single source of truth for how the React app looks (`frontend/`). Both frontend people build
only with what is defined here; a change to this file is a change to a shared file and goes
through its owner (F2, see `IDEA.md`). Page-specific deviations go into `pages/<page>.md`.

- **Tokens in code:** [`frontend/src/styles/tokens.css`](../../frontend/src/styles/tokens.css)
  (light on `:root`, dark on `[data-theme="dark"]`), base rules in
  [`base.css`](../../frontend/src/styles/base.css). Components use the CSS variables, never raw colours.
- **Theme logic:** [`frontend/src/app/theme.ts`](../../frontend/src/app/theme.ts) and
  [`sun.ts`](../../frontend/src/app/sun.ts).
- **Spec:** [`docs/frontend-plan.md`](../../docs/frontend-plan.md), "The look" and "Light, dark
  and the time of day".

## Principle

**The interface is calm, the map carries the colour, and every colour means something.**

One panel on the left, one typeface, few sizes, no shadows on resting surfaces, no gradients,
no decorative icons, no emoji. Space and one tone step separate areas, not lines and boxes.
One primary action per view, in ink.

## Interface colours

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ground` | `#f4f3f0` | `#121211` | page, empty map, second tone step |
| `--surface` | `#ffffff` | `#1c1c1a` | panel, cards, inputs |
| `--ink` | `#1d1d1b` | `#eceae5` | text, primary button |
| `--on-ink` | `#ffffff` | `#1c1c1a` | text on the primary button |
| `--muted` | `#5f5e59` | `#a8a69f` | secondary text, hints, units |
| `--line` | `#e3e1dc` | `#34332f` | hairlines and input borders only, never text |
| `--accent` | `#0d366b` | `#8fb3ec` | focus ring, selected state, links |

Contrast (checked by `tokens.test.ts`, minimum 4.5:1 for every text pair):

| Pair | Light | Dark |
|---|---:|---:|
| ink on surface | 16.9 | 14.2 |
| muted on surface | 6.5 | 7.0 |
| muted on ground | 5.9 | 7.7 |
| accent on surface | 12.0 | 8.0 |
| on-ink on ink (button) | 16.9 | 14.2 |

## Data colours (map, legend, shade strip)

Each colour has exactly one meaning, the same in both themes; the dark values are lighter so they
stay visible on the dimmed base map. The legend names every colour, and colour is never the only
signal (the route card states shade in %).

| Token | Light | Dark | Meaning | Map layer |
|---|---|---|---|---|
| `--route-cool` | `#0d366b` | `#6fa0f0` | cool & safe route, width 5.5 | `route-cool` |
| `--route-fast` | `#e8762b` | `#f08c45` | fastest route, width 4, offset 6.5 px beside the cool route | `route-fast` |
| `--sun` | `#f2b705` | `#f5c533` | sunny parts of the cool route (shady in winter), dashed `[1, 2]` | `route-sunny` |
| `--shadow` | `#5c554d` | `#736b60` | shadow at the chosen time, opacity 0.42; warm grey, so the blue route, the water and the violet rain stay apart from it | `shadows` |
| `--danger` | `#d03b3b` | `#e25b5b` | danger spots (bike), width 4, opacity 0.55 | `danger` |
| `--green-area` | `#9ccf8f` | `#5f8f55` | parks, meadows, woods, opacity 0.45 | `green` |
| `--water` | `#8cc4d8` | `#2f6476` | rivers, canals, lakes, opacity 0.8 (kind `water` of `/api/green`) | `green` |
| `--tree` | `#3f8f4a` | `#6db177` | tree crowns at real size, opacity 0.7 (below zoom 16); crown of the 3D tree model (from zoom 16) | `trees`, `tree-models` |
| `--tree-trunk` | `#8a7d6c` | `#8c8072` | trunk of the 3D tree model (from zoom 16) | `tree-models` |
| `--tree-autumn-1`, `-2`, `-3` | `#e0a03a`, `#c96a2b`, `#9a6b34` | `#e8b45a`, `#d98545`, `#b48a55` | autumn crowns (Sep–Nov): amber, rust, brown, no red (kept apart from `--danger`), one of the three per tree (stable `hue` from its position), opacity as `--tree` | `trees`, `tree-models` |
| `--tree-winter` | `#a89c8c` | `#9a8f80` | bare winter crowns (Dec–Feb or "Winter: Sonne suchen"), opacity 0.25 flat, 0.6 in 3D | `trees`, `tree-models` |
| `--green-autumn` | `#c9b77a` | `#8a7d4a` | parks, meadows, woods in autumn, opacity 0.45 | `green` |
| `--green-winter` | `#c7cfc0` | `#5d6a58` | parks, meadows, woods in winter, opacity 0.3 | `green` |
| `--building-low` → `--building-high` | `#e4e2dc` → `#b9b6ae` | `#3a3936` → `#5c5a55` | 3D buildings by height, 0 → 30 m | `buildings` |

Shade strip and badges use three states with the same thresholds as the map: **sun** (shade
< 0.3, `--sun`), **half shade** (0.3–0.7, stripes of `--shadow` and `--sun`), **shade** (≥ 0.7,
`--shadow`).

Layer order, bottom to top: base map, green (with water), shadows, trees (flat below zoom 16, then the 3D tree
model `public/models/tree.fbx`), danger, buildings, routes.
Each route line has a `--surface` casing 3 px wider below it, so it stands out on water, green and shadow.
The fastest route runs 6.5 px beside the cool one, so both show where they share a street. Place labels
that would overlap an earlier one in the catalogue are hidden.
Green and water load once for the whole city (`/api/green`), so they show at every zoom.
Trees and green areas follow the season of the chosen date (`map/season.ts`; spring looks like summer); the winter toggle shows the winter look. Visual only: the shade computation keeps the summer crowns.

Base map (OSM raster): `raster-saturation: -1`, `raster-brightness-min: 0.15`,
`raster-contrast: -0.15`; dark adds `raster-brightness-max: 0.35`. Attribution as in the
prototype, plus "Grünflächen: OpenStreetMap".

## Type

One family: `--font` = Geist, falling back to the system UI font (`system-ui`). Geist is used when
installed; bundling it (e.g. `@fontsource-variable/geist`) is a separate decision, because it is
a new dependency. Numbers use tabular figures (`.num`, tables).

| Token | Size | Use |
|---|---:|---|
| `--text-xs` | 12 px | legend, attribution, footnotes |
| `--text-sm` | 14 px | labels, table cells, chips |
| `--text-md` | 16 px | body, inputs (never smaller, so phones do not zoom) |
| `--text-lg` | 20 px | card headline |
| `--text-xl` | 28 px | the key number (extra minutes, shade %) |

Line height `--leading` 1.5. Weights: 400 body, 600 headlines, labels and the primary button.

## Space, size, shape

- Spacing on a 4 px base: `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 24, `--space-6` 32.
- Panel: `--panel-width` 380 px, padding `--space-5`, radius `--radius` 8 px, `--surface`, no shadow;
  sections separated by `--space-5`, not by lines.
- Cards: radius 8 px, `--ground` on the panel (one tone step).
- Inputs, buttons, chips: radius `--radius-sm` 6 px, height at least `--touch` 44 px.

## Components

- **Primary button** (`.button-primary`): ink background, `--on-ink` text, weight 600; at most one per
  view ("Route berechnen", later "Route starten"). Hover: opacity 0.88.
- **Secondary button:** transparent, `--ink` text, 1 px `--line` border.
- **Inputs:** `--surface`, 1 px `--line` border, visible label above (never placeholder-only),
  search on submit only (Nominatim policy).
- **Switches (mode, language, theme):** native `<select>` or a radio group with a visible label;
  the selected option uses `--accent`.
- **Route card:** the two routes as rows (length, time, shade %, danger or "–" on foot), the finding
  as one sentence with the key number in `--text-xl`, then the shade strip.
- **Legend:** one row per data colour above: swatch, meaning, layer switch.
- **Messages:** plain sentences in `--muted` (empty states) or `--ink` (errors), next to the place
  they concern; no red text for errors (red means danger on the map).

## Light, dark, automatic

Three settings: **Hell**, **Dunkel**, **Automatisch** (default). Automatic follows the sun at the
time chosen in the app, not the clock: `resolveTheme("auto", elevation)` is dark when the sun is
below the horizon (`sun.elevation` from `/api/route`, or `sunElevation()` in the browser before a
route exists). The app sets `data-theme` on `<html>`; both themes share every rule above.

## Motion

Subtle only: state changes 180 ms (`--duration`, `--ease`), opacity and colour, never layout
properties. `prefers-reduced-motion: reduce` turns transitions off (`base.css`). Map camera moves
are the only larger motion.

## Accessibility checklist (every UI issue)

- [ ] Text contrast ≥ 4.5:1 in light and dark (tokens only, so this holds by construction)
- [ ] Visible focus (`:focus-visible` ring in `--accent`), full keyboard use
- [ ] Touch targets ≥ 44 × 44 px, 8 px apart (exception: MapLibre's zoom in, zoom out and compass
  stay one joined group, 44 px each, as on every web map)
- [ ] Every input and switch has a visible label; icon-only buttons have `aria-label`
- [ ] Colour is never the only signal; the legend names every colour
- [ ] `prefers-reduced-motion` respected; live regions (`aria-live="polite"`) for directions and route results
- [ ] Every visible string from `i18n/` (German default, English)

## Avoid

Shadows on resting surfaces, gradients, glass effects, emoji or decorative icons, more than one
typeface, sizes outside the scale, raw hex values in components, red for anything but danger,
placeholder-only labels, search as you type.

## Where this came from

Generated base: `ui-ux-pro-max` (`search.py "map route planner minimal calm" --design-system
--variance 2 --motion 2 --density 5`, 2026-10-28). Adopted: the style "Minimalism & Swiss Style"
(clean, functional, high contrast, grid-based), subtle motion, standard density and its
pre-delivery checklist. Not adopted, because the team spec (`docs/frontend-plan.md`) decides
otherwise: its orange primary on a cream ground (buttons are ink; orange means "fastest route"),
the Lora/Raleway pairing (one typeface) and the scroll-storytelling page pattern (this is a map
app with one panel, not a landing page). Data colours come from the prototype.
