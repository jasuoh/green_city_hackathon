// Where and how big each 3D tree stands (treeLayer.ts draws the model there). Pure, no WebGL.
import type { Feature, FeatureCollection, Point } from "geojson";
import { metresPerDegreeLat } from "./crown";

export const DEFAULT_HEIGHT = 8; // m, when the tree has none
export const DEFAULT_CROWN_D = 5; // m
/**
 * The crown spans the upper 60 % of the height, `crown_d` wide, centred over the tree: the shadow
 * model of the pipeline (pipeline/shademap/trees.py, shadows.py), so model and shadow agree.
 */
export const CROWN_BOTTOM = 0.4;

const CROWN_CENTRE = 0.7; // × height, as in the pipeline's tree shadows
/** The model's trunk is about 0.19 × its crown wide (public/models/tree.fbx, near the ground). */
export const TRUNK_SHARE = 0.19;

/** One tree in metres east and north of the layer's origin, turned by `turn` radians. */
export type TreePlacement = {
  east: number;
  north: number;
  crownD: number;
  height: number;
  turn: number;
};

const size = (v: unknown, fallback: number) =>
  typeof v === "number" && v > 0 ? v : fallback;

const points = (fc: FeatureCollection) =>
  fc.features.filter((f) => f.geometry?.type === "Point") as Feature<Point>[];

/** The tree points of `fc` with the fallback sizes filled in (for the flat circles); nothing else. */
export function withSizes(fc: FeatureCollection): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points(fc).map((f) => ({
      ...f,
      properties: {
        ...f.properties,
        crown_d: size(f.properties?.crown_d, DEFAULT_CROWN_D),
        height: size(f.properties?.height, DEFAULT_HEIGHT),
      },
    })),
  };
}

/** A turn in [0, 2π) from the position, so a tree looks the same on every load. */
const turnOf = (lon: number, lat: number) => {
  const h = Math.sin(lon * 12.9898 + lat * 78.233) * 43758.5453;
  return (h - Math.floor(h)) * 2 * Math.PI;
};

/** The trees of `fc` placed around `origin` [lon, lat] (the city is small: a flat local grid). */
export function treePlacements(
  fc: FeatureCollection,
  [lon0, lat0]: [number, number],
): TreePlacement[] {
  const metresPerDegreeLon =
    metresPerDegreeLat * Math.cos((lat0 * Math.PI) / 180);
  return points(fc).map((f) => {
    const [lon, lat] = f.geometry.coordinates;
    return {
      east: (lon - lon0) * metresPerDegreeLon,
      north: (lat - lat0) * metresPerDegreeLat,
      crownD: size(f.properties?.crown_d, DEFAULT_CROWN_D),
      height: size(f.properties?.height, DEFAULT_HEIGHT),
      turn: turnOf(lon, lat),
    };
  });
}

/**
 * Drawn only (not part of the shade the router uses): the shadow of each trunk, from the trunk
 * away from the sun to where the crown's shadow begins (crown centre at 0.7 × height, radius
 * crown_d / 2), as wide as the model's trunk. None at night or when the crown's shadow covers it.
 */
export function trunkShadows(
  fc: FeatureCollection,
  sun: { elevation: number; azimuth: number },
): FeatureCollection {
  if (sun.elevation <= 0) return { type: "FeatureCollection", features: [] };
  const perMetre = 1 / Math.tan((sun.elevation * Math.PI) / 180);
  const a = (sun.azimuth * Math.PI) / 180;
  const [ux, uy] = [-Math.sin(a), -Math.cos(a)]; // away from the sun, east and north
  const features: Feature[] = [];
  for (const f of points(fc)) {
    const [lon, lat] = f.geometry.coordinates;
    const crownD = size(f.properties?.crown_d, DEFAULT_CROWN_D);
    const height = size(f.properties?.height, DEFAULT_HEIGHT);
    const length = CROWN_CENTRE * height * perMetre - crownD / 2;
    if (length <= 0) continue;
    const half = (TRUNK_SHARE * crownD) / 2;
    const dLat = 1 / metresPerDegreeLat;
    const dLon = dLat / Math.cos((lat * Math.PI) / 180);
    const at = (along: number, across: number) => [
      lon + (ux * along + uy * across) * dLon,
      lat + (uy * along - ux * across) * dLat,
    ];
    const ring = [
      at(0, half),
      at(length, half),
      at(length, -half),
      at(0, -half),
    ];
    features.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [[...ring, ring[0]]] },
      properties: {},
    });
  }
  return { type: "FeatureCollection", features };
}
