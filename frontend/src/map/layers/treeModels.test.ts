import type { Feature, FeatureCollection, Point, Polygon } from "geojson";
import { expect, test } from "vitest";
import { metresPerDegreeLat } from "./crown";
import { DEFAULT_CROWN_D, DEFAULT_HEIGHT, treeModels } from "./treeModels";

const LON = 9.2189;
const LAT = 49.1427;

const tree = (props: Record<string, unknown>): Feature<Point> => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: [LON, LAT] },
  properties: props,
});
const collection = (...features: Feature[]): FeatureCollection => ({
  type: "FeatureCollection",
  features,
});
const parts = (fc: FeatureCollection, part: string) =>
  fc.features.filter((f) => f.properties?.part === part) as Feature<Polygon>[];

/** Distance in metres of a vertex from the tree, and the widest one of a ring. */
const metres = ([lon, lat]: number[]) =>
  Math.hypot(
    (lon - LON) * metresPerDegreeLat * Math.cos((LAT * Math.PI) / 180),
    (lat - LAT) * metresPerDegreeLat,
  );
const radius = (f: Feature<Polygon>) =>
  Math.max(...f.geometry.coordinates[0].map(metres));

test("one tree: the point, a trunk and two crown tiers", () => {
  const fc = treeModels(collection(tree({ crown_d: 8, height: 12 })));
  expect(fc.features.map((f) => f.geometry.type)).toEqual([
    "Point",
    "Polygon",
    "Polygon",
    "Polygon",
  ]);
  expect(parts(fc, "trunk")).toHaveLength(1);
  expect(parts(fc, "crown")).toHaveLength(2);
});

test("the trunk reaches 35 % of the height, the crown from there to the top", () => {
  const fc = treeModels(collection(tree({ crown_d: 8, height: 12 })));
  const [trunk] = parts(fc, "trunk");
  const [lower, upper] = parts(fc, "crown");
  expect(trunk.properties?.base).toBe(0);
  expect(trunk.properties?.top).toBeCloseTo(4.2, 9);
  expect(lower.properties?.base).toBe(trunk.properties?.top);
  expect(lower.properties?.top).toBeCloseTo(upper.properties?.base, 9);
  expect(upper.properties?.top).toBe(12);
});

test("the crown is as wide as crown_d, the trunk thin, all around the tree", () => {
  const fc = treeModels(collection(tree({ crown_d: 8, height: 12 })));
  const [trunk] = parts(fc, "trunk");
  const [lower, upper] = parts(fc, "crown");
  expect(radius(lower)).toBeCloseTo(4, 2); // vertices on the circle of the flat view
  expect(radius(upper)).toBeLessThan(4);
  expect(radius(trunk)).toBeLessThan(0.5);
  // closed octagon centred on the tree
  const ring = lower.geometry.coordinates[0];
  expect(ring).toHaveLength(9);
  expect(ring[0]).toEqual(ring[8]);
  const mean = (i: number) =>
    ring.slice(0, 8).reduce((s, c) => s + c[i], 0) / 8;
  expect(mean(0)).toBeCloseTo(LON, 9);
  expect(mean(1)).toBeCloseTo(LAT, 9);
});

test("a missing or broken size falls back to 8 m high and 5 m wide", () => {
  expect([DEFAULT_HEIGHT, DEFAULT_CROWN_D]).toEqual([8, 5]);
  for (const props of [{}, { crown_d: null, height: 0 }, { crown_d: -1 }]) {
    const fc = treeModels(collection(tree(props)));
    expect(fc.features[0].properties).toMatchObject({ crown_d: 5, height: 8 });
    expect(parts(fc, "crown")[1].properties?.top).toBe(8);
    expect(radius(parts(fc, "crown")[0])).toBeCloseTo(2.5, 2);
  }
});

test("an empty tile and features that are not points draw nothing", () => {
  expect(treeModels(collection()).features).toEqual([]);
  const line: Feature = {
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: [
        [LON, LAT],
        [LON, LAT],
      ],
    },
    properties: {},
  };
  expect(treeModels(collection(line)).features).toEqual([]);
});
