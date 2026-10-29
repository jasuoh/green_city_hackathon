// Order and paint of the data layers (design-system/cool-safe-routes/MASTER.md, "Data colours").
import type { MapSeason } from "../season";
import { crownRadius } from "./crown";

/** Bottom to top; the base map ("osm") is below all of them. */
export const LAYER_ORDER = [
  "rain", // under the water and the parks, so the river stays blue in the rain
  "green",
  "shadows",
  "trees",
  "tree-models",
  "danger",
  "air",
  "buildings",
  "route-fast-casing",
  "route-fast",
  "route-cool-casing",
  "route-cool",
  "route-sunny",
] as const;
export type DataLayerId = (typeof LAYER_ORDER)[number];

/** The existing layer to insert `id` before, so the order holds whatever mounts first. */
export function beforeIdFor(
  id: DataLayerId,
  existing: string[],
): string | undefined {
  const above = LAYER_ORDER.slice(
    LAYER_ORDER.indexOf(id) + 1,
  ) as readonly string[];
  return existing.find((l) => above.includes(l));
}

export type DataColors = {
  greenArea: string;
  water: string;
  tree: string;
  treeTrunk: string;
  treeAutumn: [string, string, string];
  treeWinter: string;
  greenAutumn: string;
  greenWinter: string;
  shadow: string;
  danger: string;
  buildingLow: string;
  buildingHigh: string;
};

/**
 * CSS tokens (styles/tokens.css) of `theme`, e.g. readTokens("dark", ["accent"]). Read from a
 * hidden probe element with its own data-theme, so the result does not depend on when the page's
 * data-theme attribute is updated (the app sets it in an effect that runs after its children's).
 */
export function readTokens<K extends string>(
  theme: "light" | "dark",
  names: K[],
): Record<K, string> {
  const probe = document.createElement("div");
  probe.dataset.theme = theme;
  probe.hidden = true;
  document.body.append(probe);
  const css = getComputedStyle(probe);
  const tokens = Object.fromEntries(
    names.map((n) => [n, css.getPropertyValue(`--${n}`).trim()]),
  ) as Record<K, string>;
  probe.remove();
  return tokens;
}

/** The data colours of `theme`. */
export function readDataColors(theme: "light" | "dark"): DataColors {
  const v = readTokens(theme, [
    "green-area",
    "water",
    "tree",
    "tree-trunk",
    "tree-autumn-1",
    "tree-autumn-2",
    "tree-autumn-3",
    "tree-winter",
    "green-autumn",
    "green-winter",
    "shadow",
    "danger",
    "building-low",
    "building-high",
  ]);
  return {
    greenArea: v["green-area"],
    water: v.water,
    tree: v.tree,
    treeTrunk: v["tree-trunk"],
    treeAutumn: [v["tree-autumn-1"], v["tree-autumn-2"], v["tree-autumn-3"]],
    treeWinter: v["tree-winter"],
    greenAutumn: v["green-autumn"],
    greenWinter: v["green-winter"],
    shadow: v.shadow,
    danger: v.danger,
    buildingLow: v["building-low"],
    buildingHigh: v["building-high"],
  };
}

export const shadowsPaint = (c: DataColors) => ({
  "fill-color": c.shadow,
  "fill-opacity": 0.42,
});

export const dangerPaint = (c: DataColors) => ({
  "line-color": c.danger,
  "line-width": 4,
  "line-opacity": 0.55,
});

export const buildingsPaint = (c: DataColors) => ({
  "fill-extrusion-color": [
    "interpolate",
    ["linear"],
    ["get", "height"],
    0,
    c.buildingLow,
    30,
    c.buildingHigh,
  ],
  "fill-extrusion-height": ["get", "height"],
  "fill-extrusion-base": ["get", "min_height"],
  "fill-extrusion-opacity": 0.82,
});

export type RouteColors = Record<"route-fast" | "route-cool" | "sun", string>;

/** px the fastest route runs beside the cool one: both stay visible where they share a street. */
export const FAST_OFFSET = 6.5;

export const routeFastPaint = (c: RouteColors) => ({
  "line-color": c["route-fast"],
  "line-width": 4,
  "line-offset": FAST_OFFSET,
});

export const routeCoolPaint = (c: RouteColors) => ({
  "line-color": c["route-cool"],
  "line-width": 5.5,
});

/** A light outline under a route line of `width` (and its `offset`), so it stands out on any background. */
export const routeCasingPaint = (color: string, width: number, offset = 0) => ({
  "line-color": color,
  "line-width": width + 3,
  "line-offset": offset,
});

export const routeSunnyPaint = (c: RouteColors) => ({
  "line-color": c.sun,
  "line-width": 3,
  "line-dasharray": [1, 2],
});

/**
 * Crown colours (one per tree by its `hue` 0..2 when there are three) and green areas of `season`:
 * autumn warm at the summer opacity, winter bare and muted (the 3D crowns at `modelOpacity`).
 * Spring looks like summer.
 */
export function seasonLook(c: DataColors, season: MapSeason) {
  if (season === "autumn")
    return {
      crowns: c.treeAutumn,
      crownOpacity: 0.4,
      modelOpacity: 1,
      greenArea: c.greenAutumn,
      greenOpacity: 0.45,
    };
  if (season === "winter")
    return {
      crowns: [c.treeWinter],
      crownOpacity: 0.25,
      modelOpacity: 0.6,
      greenArea: c.greenWinter,
      greenOpacity: 0.3,
    };
  return {
    crowns: [c.tree],
    crownOpacity: 0.4, // flat crowns (zoom 15) stay behind the routes (#110)
    modelOpacity: 1,
    greenArea: c.greenArea,
    greenOpacity: 0.45,
  };
}

/** Green areas by kind; water (rivers, canals, lakes) in its own colour and more opaque. */
export const greenPaint = (c: DataColors, season: MapSeason = "summer") => {
  const look = seasonLook(c, season);
  return {
    "fill-color": ["match", ["get", "kind"], "water", c.water, look.greenArea],
    "fill-opacity": ["match", ["get", "kind"], "water", 0.8, look.greenOpacity],
  };
};

/** Tree crowns at their real size around `lat` (circles grow with the zoom). */
export const treesPaint = (
  c: DataColors,
  lat: number,
  season: MapSeason = "summer",
) => {
  const { crowns, crownOpacity } = seasonLook(c, season);
  const [a, b, rest] = crowns;
  return {
    "circle-color":
      crowns.length === 1 ? a : ["match", ["get", "hue"], 0, a, 1, b, rest],
    "circle-opacity": crownOpacity,
    "circle-radius": crownRadius(lat),
  };
};

/**
 * Fine dust (PM2.5) by rank among the measured streets: clean, middle, most dust. Fixed in both
 * themes and clear of the danger and route colours (docs/superpowers/plans, F1-7).
 */
export const AIR_COLORS = {
  clean: "#4c9a8a",
  middle: "#e3c35a",
  dusty: "#8e3b8e",
} as const;

export const airPaint = () => ({
  "line-color": [
    "interpolate",
    ["linear"],
    ["get", "pm_rank"],
    0,
    AIR_COLORS.clean,
    0.5,
    AIR_COLORS.middle,
    1,
    AIR_COLORS.dusty,
  ],
  "line-width": 4,
  "line-opacity": 0.8,
});
