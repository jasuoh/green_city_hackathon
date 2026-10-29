import type { Feature, FeatureCollection } from "geojson";
import { expect, test } from "vitest";
import { metresPerDegreeLat } from "./crown";
import {
  DEFAULT_CROWN_D,
  DEFAULT_HEIGHT,
  treePlacements,
  withSizes,
} from "./treeModels";

const ORIGIN: [number, number] = [9.2193, 49.1417];

const tree = (
  lon: number,
  lat: number,
  props: Record<string, unknown>,
): Feature => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [lon, lat] },
  properties: props,
});
const collection = (...features: Feature[]): FeatureCollection => ({
  type: "FeatureCollection",
  features,
});
const line: Feature = {
  type: "Feature",
  geometry: { type: "LineString", coordinates: [ORIGIN, ORIGIN] },
  properties: {},
};

test("a placement carries the tree's crown diameter and height", () => {
  const [p] = treePlacements(
    collection(tree(...ORIGIN, { crown_d: 8, height: 12 })),
    ORIGIN,
  );
  expect(p).toMatchObject({ east: 0, north: 0, crownD: 8, height: 12 });
});

test("the position is in metres east and north of the origin", () => {
  const north = 100 / metresPerDegreeLat; // 100 m in degrees of latitude
  const east =
    100 / (metresPerDegreeLat * Math.cos((ORIGIN[1] * Math.PI) / 180));
  const [p] = treePlacements(
    collection(
      tree(ORIGIN[0] + east, ORIGIN[1] - north, { crown_d: 8, height: 12 }),
    ),
    ORIGIN,
  );
  expect(p.east).toBeCloseTo(100, 1);
  expect(p.north).toBeCloseTo(-100, 1);
});

test("each tree gets its own turn, the same on every load", () => {
  const fc = collection(
    tree(9.22, 49.14, { crown_d: 8, height: 12 }),
    tree(9.221, 49.141, { crown_d: 8, height: 12 }),
  );
  const [a, b] = treePlacements(fc, ORIGIN);
  expect(a.turn).not.toBe(b.turn);
  for (const t of [a.turn, b.turn]) {
    expect(t).toBeGreaterThanOrEqual(0);
    expect(t).toBeLessThan(2 * Math.PI);
  }
  expect(treePlacements(fc, ORIGIN)[0].turn).toBe(a.turn);
});

test("a missing or broken size falls back to 8 m high and 5 m wide", () => {
  expect([DEFAULT_HEIGHT, DEFAULT_CROWN_D]).toEqual([8, 5]);
  for (const props of [{}, { crown_d: null, height: 0 }, { crown_d: -1 }]) {
    const fc = collection(tree(...ORIGIN, props));
    expect(treePlacements(fc, ORIGIN)[0]).toMatchObject({
      crownD: 5,
      height: 8,
    });
    // the flat circles get the same sizes
    expect(withSizes(fc).features[0].properties).toMatchObject({
      crown_d: 5,
      height: 8,
    });
  }
});

test("an empty tile and features that are not points draw nothing", () => {
  expect(treePlacements(collection(), ORIGIN)).toEqual([]);
  expect(treePlacements(collection(line), ORIGIN)).toEqual([]);
  expect(withSizes(collection(line)).features).toEqual([]);
});

test("each tree gets an autumn colour 0..2 from its position, the same in 2D and 3D", () => {
  const fc = collection(
    ...Array.from({ length: 30 }, (_, i) =>
      tree(9.22 + i * 0.0003, 49.14 + i * 0.0002, { crown_d: 8, height: 12 }),
    ),
  );
  const hues = withSizes(fc).features.map((f) => f.properties?.hue);
  expect(new Set(hues)).toEqual(new Set([0, 1, 2]));
  expect(treePlacements(fc, ORIGIN).map((p) => p.hue)).toEqual(hues);
  // stable on every load
  expect(withSizes(fc).features.map((f) => f.properties?.hue)).toEqual(hues);
});
