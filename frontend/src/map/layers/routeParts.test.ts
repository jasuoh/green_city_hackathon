import { expect, test } from "vitest";
import type { RouteResponse, RouteVariant } from "../../api/types";
import { highlighted, routeBounds } from "./routeParts";
import { routeCoolPaint, routeFastPaint, routeSunnyPaint } from "./style";

const edge = (shade: number, coords: [number, number][]) => ({
  type: "Feature" as const,
  properties: { shade, danger: null },
  geometry: { type: "LineString" as const, coordinates: coords },
});
const variant = (features: ReturnType<typeof edge>[]): RouteVariant => ({
  geojson: { type: "FeatureCollection", features },
  length_m: 0,
  time_s: 0,
  shade: 0,
  danger: null,
  measured_share: null,
});
const cool = variant([
  edge(0.1, [
    [9.2, 49.14],
    [9.21, 49.14],
  ]), // sunny
  edge(0.5, [
    [9.21, 49.14],
    [9.22, 49.15],
  ]), // half shade
  edge(0.9, [
    [9.22, 49.15],
    [9.23, 49.15],
  ]), // shade
]);

test("summer highlights the sunny parts (shade < 0.3)", () => {
  expect(
    highlighted(cool.geojson, "summer").features.map((f) => f.properties.shade),
  ).toEqual([0.1]);
});

test("winter highlights the shady parts (shade > 0.7)", () => {
  expect(
    highlighted(cool.geojson, "winter").features.map((f) => f.properties.shade),
  ).toEqual([0.9]);
});

test("the bounds cover both routes", () => {
  const route = {
    fastest: variant([
      edge(0.2, [
        [9.205, 49.13],
        [9.235, 49.16],
      ]),
    ]),
    cool_safe: cool,
  } as RouteResponse;
  expect(routeBounds(route)).toEqual([9.2, 49.13, 9.235, 49.16]);
});

test("no bounds without a route line", () => {
  expect(
    routeBounds({
      fastest: variant([]),
      cool_safe: variant([]),
    } as unknown as RouteResponse),
  ).toBeNull();
});

test("line paint from the design system", () => {
  expect(routeFastPaint({ "route-fast": "#e8762b" } as never)).toMatchObject({
    "line-color": "#e8762b",
    "line-width": 4,
  });
  expect(routeCoolPaint({ "route-cool": "#0d366b" } as never)).toMatchObject({
    "line-color": "#0d366b",
    "line-width": 5.5,
  });
  expect(routeSunnyPaint({ sun: "#f2b705" } as never)).toEqual({
    "line-color": "#f2b705",
    "line-width": 3,
    "line-dasharray": [1, 2],
  });
});
