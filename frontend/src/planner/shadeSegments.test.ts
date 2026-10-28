import type { Feature, LineString } from "geojson";
import { expect, test } from "vitest";
import type { RouteVariant } from "../api/types";
import { shadeSegments, stripRects, stripSummary } from "./shadeSegments";

const DEG_PER_M = 1 / 111195; // along a meridian
let lat = 49.14;

/** A straight edge of `m` metres going north from where the previous one ended. */
function edge(m: number, shade: number) {
  const from = lat;
  lat += m * DEG_PER_M;
  return {
    type: "Feature",
    properties: { shade, danger: null },
    geometry: {
      type: "LineString",
      coordinates: [
        [9.21, from],
        [9.21, lat],
      ],
    },
  } as Feature<LineString, { shade: number; danger: number | null }>;
}

const route = (...features: ReturnType<typeof edge>[]) =>
  ({ type: "FeatureCollection", features }) as RouteVariant["geojson"];

const rounded = (s: ReturnType<typeof shadeSegments>) =>
  s.map(({ kind, fromM, toM }) => ({
    kind,
    fromM: Math.round(fromM),
    toM: Math.round(toM),
  }));

test("merges neighbouring edges of one kind and measures them along the route", () => {
  const s = shadeSegments(route(edge(100, 0.9), edge(50, 0.8), edge(30, 0.1)));
  expect(rounded(s)).toEqual([
    { kind: "shade", fromM: 0, toM: 150 },
    { kind: "sun", fromM: 150, toM: 180 },
  ]);
});

test("0.3 to 0.7 is half shade; the limits belong to shade and half", () => {
  const s = shadeSegments(
    route(edge(10, 0.7), edge(10, 0.5), edge(10, 0.3), edge(10, 0.29)),
  );
  expect(s.map((x) => x.kind)).toEqual(["shade", "half", "sun"]);
});

test("zero-length edges add no segment", () => {
  const flat = {
    ...edge(0, 0.1),
    geometry: { type: "LineString", coordinates: [[9.21, lat]] },
  } as ReturnType<typeof edge>;
  const s = shadeSegments(route(edge(50, 0.9), flat, edge(50, 0.8)));
  expect(rounded(s)).toEqual([{ kind: "shade", fromM: 0, toM: 100 }]);
});

test("an empty route has no segments", () => {
  expect(shadeSegments(route())).toEqual([]);
});

test("summary names the shade share and the number of sunny parts", () => {
  const s = shadeSegments(
    route(
      edge(100, 0.9),
      edge(20, 0.1),
      edge(50, 0.8),
      edge(20, 0.2),
      edge(10, 0.5),
    ),
  );
  expect(stripSummary(s, 0.56, "de")).toBe(
    "56 % Schatten, 2 sonnige Abschnitte",
  );
  expect(stripSummary(s, 0.56, "en")).toBe("56% shade, 2 sunny parts");
  expect(stripSummary(s.slice(0, 2), 0.83, "de")).toBe(
    "83 % Schatten, 1 sonniger Abschnitt",
  );
  expect(stripSummary(s.slice(0, 1), 1, "en")).toBe(
    "100% shade, no sunny parts",
  );
});

test("strip rects: percent of the route, half shade drawn last", () => {
  const rects = stripRects([
    { kind: "shade", fromM: 0, toM: 50 },
    { kind: "half", fromM: 50, toM: 150 },
    { kind: "sun", fromM: 150, toM: 200 },
  ]);
  expect(rects).toEqual([
    { kind: "shade", key: 0, x: 0, width: 25 },
    { kind: "sun", key: 150, x: 75, width: 25 },
    { kind: "half", key: 50, x: 25, width: 50 },
  ]);
  expect(stripRects([])).toEqual([]);
});
