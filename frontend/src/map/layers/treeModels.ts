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

/**
 * Trunk diameter at the foot (m): 4 % of the height, so big trees get thick trunks and young ones
 * thin ones, 0.2 to 1 m, and at most a quarter of the crown (a poplar). Visual only: the shade
 * model has no trunks.
 */
export function trunkDiameter(height: number, crownD: number): number {
  return Math.min(1, Math.max(0.2, Math.min(0.04 * height, crownD / 4)));
}

/**
 * One tree in metres east and north of the layer's origin, turned by `turn` radians; `hue` (0..2)
 * picks its autumn colour (style.ts seasonLook).
 */
export type TreePlacement = {
  east: number;
  north: number;
  crownD: number;
  height: number;
  trunkD: number;
  turn: number;
  hue: number;
};

const size = (v: unknown, fallback: number) =>
  typeof v === "number" && v > 0 ? v : fallback;

const points = (fc: FeatureCollection) =>
  fc.features.filter((f) => f.geometry?.type === "Point") as Feature<Point>[];

/** A number in [0, 1) from the position, so a tree looks the same on every load. */
const hash = (lon: number, lat: number, seed: number) => {
  const h = Math.sin(lon * 12.9898 + lat * 78.233 + seed) * 43758.5453;
  return h - Math.floor(h);
};
const turnOf = (lon: number, lat: number) => hash(lon, lat, 0) * 2 * Math.PI;
const hueOf = (lon: number, lat: number) => Math.floor(hash(lon, lat, 1) * 3);

/** The tree points of `fc` with the fallback sizes and `hue` filled in (for the flat circles). */
export function withSizes(fc: FeatureCollection): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points(fc).map((f) => ({
      ...f,
      properties: {
        ...f.properties,
        crown_d: size(f.properties?.crown_d, DEFAULT_CROWN_D),
        height: size(f.properties?.height, DEFAULT_HEIGHT),
        hue: hueOf(...(f.geometry.coordinates as [number, number])),
      },
    })),
  };
}

/** The trees of `fc` placed around `origin` [lon, lat] (the city is small: a flat local grid). */
export function treePlacements(
  fc: FeatureCollection,
  [lon0, lat0]: [number, number],
): TreePlacement[] {
  const metresPerDegreeLon =
    metresPerDegreeLat * Math.cos((lat0 * Math.PI) / 180);
  return points(fc).map((f) => {
    const [lon, lat] = f.geometry.coordinates;
    const crownD = size(f.properties?.crown_d, DEFAULT_CROWN_D);
    const height = size(f.properties?.height, DEFAULT_HEIGHT);
    return {
      east: (lon - lon0) * metresPerDegreeLon,
      north: (lat - lat0) * metresPerDegreeLat,
      crownD,
      height,
      trunkD: trunkDiameter(height, crownD),
      turn: turnOf(lon, lat),
      hue: hueOf(lon, lat),
    };
  });
}
