// Low-poly 3D trees for the tilted map: a trunk and two stacked crown tiers per tree, as polygons
// for fill-extrusion layers (properties `part`, `base`, `top` in m).
import type { Feature, FeatureCollection, Point, Polygon } from "geojson";
import { metresPerDegreeLat } from "./crown";

export const DEFAULT_HEIGHT = 8; // m, when the tree has none
export const DEFAULT_CROWN_D = 5; // m
const TRUNK_D = 0.4; // m
const TRUNK_SHARE = 0.35; // the crown starts at 35 % of the height
const LOWER_SHARE = 0.7; // the wide tier takes 70 % of the crown's height
const UPPER_D = 0.6; // the top tier is 60 % as wide

const size = (v: unknown, fallback: number) =>
  typeof v === "number" && v > 0 ? v : fallback;

/** A closed `sides`-gon of diameter `d` m around [lon, lat]; its vertices lie on the circle. */
function ring([lon, lat]: number[], d: number, sides: number): number[][] {
  const dLat = d / 2 / metresPerDegreeLat;
  const dLon = dLat / Math.cos((lat * Math.PI) / 180);
  const points = Array.from({ length: sides }, (_, k) => {
    const a = ((k + 0.5) * 2 * Math.PI) / sides; // a flat edge on top
    return [lon + dLon * Math.cos(a), lat + dLat * Math.sin(a)];
  });
  return [...points, points[0]];
}

const part = (
  name: "trunk" | "crown",
  coordinates: number[][],
  base: number,
  top: number,
): Feature<Polygon> => ({
  type: "Feature",
  geometry: { type: "Polygon", coordinates: [coordinates] },
  properties: { part: name, base, top },
});

/**
 * The tree points of `fc` with their sizes (fallbacks filled in, for the flat circles), followed by
 * their models: trunk 0 → 35 % of `height`, a crown of `crown_d` up to 70 % of the rest and a
 * narrower tier to `height`. Anything that is not a point is left out.
 */
export function treeModels(fc: FeatureCollection): FeatureCollection {
  const points: Feature[] = [];
  const models: Feature[] = [];
  for (const f of fc.features) {
    if (f.geometry?.type !== "Point") continue;
    const at = (f.geometry as Point).coordinates;
    const height = size(f.properties?.height, DEFAULT_HEIGHT);
    const crownD = size(f.properties?.crown_d, DEFAULT_CROWN_D);
    const base = height * TRUNK_SHARE;
    const middle = base + (height - base) * LOWER_SHARE;
    points.push({
      ...f,
      properties: { ...f.properties, crown_d: crownD, height },
    });
    models.push(
      part("trunk", ring(at, TRUNK_D, 6), 0, base),
      part("crown", ring(at, crownD, 8), base, middle),
      part("crown", ring(at, crownD * UPPER_D, 8), middle, height),
    );
  }
  return { type: "FeatureCollection", features: [...points, ...models] };
}
