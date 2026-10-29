// Base map: OSM raster in grey (as the prototype), dimmed in the dark theme.
import type { MapOptions } from "maplibre-gl";

export type StyleSpecification = Exclude<
  MapOptions["style"],
  string | undefined
>;
type Theme = "light" | "dark";

export const ATTRIBUTION =
  "© OpenStreetMap · LoD2: LGL, dl-de/by-2.0 · Baumkataster: Stadt Heilbronn · ATRAI · " +
  "Valhalla/FOSSGIS · Suche: Nominatim · Grünflächen und Gewässer: OpenStreetMap";

/** Start view: Marktplatz (docs/superpowers/plans/2026-10-28-frontend-plan.md). */
export const START_VIEW = {
  center: [9.2193, 49.1417] as [number, number],
  zoom: 15,
  pitch: 55,
};

/** The one paint value that differs: switching it avoids reloading the style and its layers. */
export const brightnessMax = (theme: Theme) => (theme === "dark" ? 0.35 : 1);

export function baseStyle(theme: Theme): StyleSpecification {
  return {
    version: 8,
    sources: {
      osm: {
        type: "raster",
        tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        maxzoom: 19,
        attribution: ATTRIBUTION,
      },
    },
    layers: [
      {
        id: "osm",
        type: "raster",
        source: "osm",
        paint: {
          "raster-saturation": -1,
          "raster-brightness-min": 0.15,
          "raster-contrast": -0.15,
          "raster-brightness-max": brightnessMax(theme),
        },
      },
    ],
  };
}
