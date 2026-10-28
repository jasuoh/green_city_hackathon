// Order and paint of the data layers (design-system/cool-safe-routes/MASTER.md, "Data colours").

/** Bottom to top; the base map ("osm") is below all of them. */
export const LAYER_ORDER = [
  "green",
  "shadows",
  "trees",
  "danger",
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
  shadow: string;
  danger: string;
  buildingLow: string;
  buildingHigh: string;
};

/**
 * The data colours of `theme` from the CSS tokens (styles/tokens.css). Read from a hidden probe
 * element with its own data-theme, so the result does not depend on when the page's data-theme
 * attribute is updated.
 */
export function readDataColors(theme: "light" | "dark"): DataColors {
  const probe = document.createElement("div");
  probe.dataset.theme = theme;
  probe.hidden = true;
  document.body.append(probe);
  const css = getComputedStyle(probe);
  const v = (name: string) => css.getPropertyValue(`--${name}`).trim();
  const colors = {
    shadow: v("shadow"),
    danger: v("danger"),
    buildingLow: v("building-low"),
    buildingHigh: v("building-high"),
  };
  probe.remove();
  return colors;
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
