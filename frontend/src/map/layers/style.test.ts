import { expect, test } from "vitest";
import {
  beforeIdFor,
  buildingsPaint,
  dangerPaint,
  type DataColors,
  shadowsPaint,
} from "./style";

const colors: DataColors = {
  shadow: "#2a4d8f",
  danger: "#d03b3b",
  buildingLow: "#e4e2dc",
  buildingHigh: "#b9b6ae",
};

test("a layer goes below the first existing layer that belongs above it", () => {
  expect(beforeIdFor("shadows", ["osm", "buildings"])).toBe("buildings");
  expect(beforeIdFor("danger", ["osm", "shadows", "buildings"])).toBe(
    "buildings",
  );
  expect(beforeIdFor("shadows", ["osm", "danger", "route-cool"])).toBe(
    "danger",
  );
});

test("a layer with nothing above it goes on top", () => {
  expect(
    beforeIdFor("buildings", ["osm", "shadows", "danger"]),
  ).toBeUndefined();
  expect(beforeIdFor("shadows", ["osm"])).toBeUndefined();
});

test("paint values from the design system", () => {
  expect(shadowsPaint(colors)).toEqual({
    "fill-color": "#2a4d8f",
    "fill-opacity": 0.42,
  });
  expect(dangerPaint(colors)).toEqual({
    "line-color": "#d03b3b",
    "line-width": 4,
    "line-opacity": 0.55,
  });
  const b = buildingsPaint(colors);
  expect(b["fill-extrusion-color"]).toEqual([
    "interpolate",
    ["linear"],
    ["get", "height"],
    0,
    "#e4e2dc",
    30,
    "#b9b6ae",
  ]);
  expect(b["fill-extrusion-height"]).toEqual(["get", "height"]);
  expect(b["fill-extrusion-base"]).toEqual(["get", "min_height"]);
});
