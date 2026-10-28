import type { Feature, FeatureCollection, Polygon } from "geojson";
import { expect, test } from "vitest";
import { metresPerDegreeLat } from "./crown";
import {
  DEFAULT_CROWN_D,
  DEFAULT_HEIGHT,
  TRUNK_SHARE,
  treePlacements,
  trunkShadows,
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

/** Metres east and north of ORIGIN of a ring's vertices. */
const local = (ring: number[][]) =>
  ring.map(([lon, lat]) => [
    (lon - ORIGIN[0]) *
      metresPerDegreeLat *
      Math.cos((ORIGIN[1] * Math.PI) / 180),
    (lat - ORIGIN[1]) * metresPerDegreeLat,
  ]);

test("a trunk shadow runs from the trunk away from the sun to the crown's shadow", () => {
  // sun in the south at 45°: the shadow points north, 1 m per metre of height
  const fc = trunkShadows(
    collection(tree(...ORIGIN, { crown_d: 4, height: 10 })),
    { elevation: 45, azimuth: 180 },
  );
  expect(fc.features).toHaveLength(1);
  const ring = local((fc.features[0].geometry as Polygon).coordinates[0]);
  expect(ring[0]).toEqual(ring[ring.length - 1]);
  const xs = ring.map(([x]) => x);
  const ys = ring.map(([, y]) => y);
  // crown centre at 0.7 × 10 m casts 7 m north; the crown's shadow (radius 2 m) starts at 5 m
  expect(Math.min(...ys)).toBeCloseTo(0, 6);
  expect(Math.max(...ys)).toBeCloseTo(5, 3);
  // as wide as the model's trunk
  expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(TRUNK_SHARE * 4, 3);
});

test("the sun in the west casts the trunk shadow to the east", () => {
  const fc = trunkShadows(
    collection(tree(...ORIGIN, { crown_d: 4, height: 10 })),
    { elevation: 45, azimuth: 270 },
  );
  const xs = local((fc.features[0].geometry as Polygon).coordinates[0]).map(
    ([x]) => x,
  );
  expect(Math.max(...xs)).toBeCloseTo(5, 3);
  expect(Math.min(...xs)).toBeCloseTo(0, 6);
});

test("no trunk shadow at night or when the crown's shadow covers the trunk's", () => {
  const fc = collection(tree(...ORIGIN, { crown_d: 4, height: 10 }));
  expect(trunkShadows(fc, { elevation: -5, azimuth: 180 }).features).toEqual(
    [],
  );
  // high sun: 7 m / tan(80°) ≈ 1.2 m, inside the crown's 2 m radius
  expect(trunkShadows(fc, { elevation: 80, azimuth: 180 }).features).toEqual(
    [],
  );
  expect(
    trunkShadows(collection(line), { elevation: 45, azimuth: 180 }).features,
  ).toEqual([]);
});
