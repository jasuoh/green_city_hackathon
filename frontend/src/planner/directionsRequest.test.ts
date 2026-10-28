import type { FeatureCollection } from "geojson";
import { expect, test } from "vitest";
import { routeLine } from "./directionsRequest";

const edge = (coordinates: [number, number][]) => ({
  type: "Feature" as const,
  properties: {},
  geometry: { type: "LineString" as const, coordinates },
});

test("routeLine joins the edges without repeating the shared points", () => {
  const fc: FeatureCollection = {
    type: "FeatureCollection",
    features: [
      edge([
        [9.21, 49.14],
        [9.22, 49.14],
      ]),
      edge([
        [9.22, 49.14],
        [9.22, 49.15],
      ]),
    ],
  };
  expect(routeLine(fc)).toEqual([
    [9.21, 49.14],
    [9.22, 49.14],
    [9.22, 49.15],
  ]);
});

test("routeLine of an empty route is empty", () => {
  expect(routeLine({ type: "FeatureCollection", features: [] })).toEqual([]);
});
