// Order and paint of the data layers (design-system/cool-safe-routes/MASTER.md, "Data colours").
import { crownRadius } from "./crown";

/** Bottom to top; the base map ("osm") is below all of them. */
export const LAYER_ORDER = [
  "green",
  "shadows",
  "trees",
  "tree-trunks",
  "tree-crowns",
  "danger",
  "air",
  "buildings",
  "route-fast",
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
  tree: string;
  treeTrunk: string;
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
    "tree",
    "tree-trunk",
    "shadow",
    "danger",
    "building-low",
    "building-high",
  ]);
  return {
    greenArea: v["green-area"],
    tree: v.tree,
    treeTrunk: v["tree-trunk"],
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

export const routeFastPaint = (c: RouteColors) => ({
  "line-color": c["route-fast"],
  "line-width": 4,
});

export const routeCoolPaint = (c: RouteColors) => ({
  "line-color": c["route-cool"],
  "line-width": 5.5,
});

export const routeSunnyPaint = (c: RouteColors) => ({
  "line-color": c.sun,
  "line-width": 3,
  "line-dasharray": [1, 2],
});

export const greenPaint = (c: DataColors) => ({
  "fill-color": c.greenArea,
  "fill-opacity": 0.45,
});

/** Tree crowns at their real size around `lat` (circles grow with the zoom). */
export const treesPaint = (c: DataColors, lat: number) => ({
  "circle-color": c.tree,
  "circle-opacity": 0.7,
  "circle-radius": crownRadius(lat),
});

/** 3D trees (treeModels.ts): each part extruded from its `base` to its `top` in m. */
export const treeTrunksPaint = (c: DataColors) => ({
  "fill-extrusion-color": c.treeTrunk,
  "fill-extrusion-base": ["get", "base"],
  "fill-extrusion-height": ["get", "top"],
});

export const treeCrownsPaint = (c: DataColors) => ({
  "fill-extrusion-color": c.tree,
  "fill-extrusion-base": ["get", "base"],
  "fill-extrusion-height": ["get", "top"],
  "fill-extrusion-opacity": 0.9,
});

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
