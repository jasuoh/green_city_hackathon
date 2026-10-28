import { expect, test } from "vitest";
import {
  beforeIdFor,
  buildingsPaint,
  dangerPaint,
  greenPaint,
  type DataColors,
  shadowsPaint,
  treesPaint,
} from "./style";

const colors: DataColors = {
  greenArea: "#9ccf8f",
  tree: "#3f8f4a",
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

test("green areas lie below the shadows, trees above them", () => {
  expect(beforeIdFor("green", ["osm", "shadows", "trees"])).toBe("shadows");
  expect(beforeIdFor("trees", ["osm", "green", "shadows", "danger"])).toBe(
    "danger",
  );
});

test("green and tree paint from the design system", () => {
  expect(greenPaint(colors)).toEqual({
    "fill-color": "#9ccf8f",
    "fill-opacity": 0.45,
  });
  const t = treesPaint(colors, 49.14);
  expect(t["circle-color"]).toBe("#3f8f4a");
  expect(t["circle-opacity"]).toBe(0.7);
  expect(t["circle-radius"][0]).toBe("interpolate");
});
