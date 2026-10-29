import { expect, test } from "vitest";
import {
  AIR_COLORS,
  airPaint,
  beforeIdFor,
  buildingsPaint,
  dangerPaint,
  greenPaint,
  routeCasingPaint,
  seasonLook,
  type DataColors,
  shadowsPaint,
  treesPaint,
} from "./style";

const colors: DataColors = {
  greenArea: "#9ccf8f",
  water: "#8cc4d8",
  tree: "#3f8f4a",
  treeTrunk: "#8a7d6c",
  treeAutumn: ["#d9822b", "#c2452d", "#9a6b34"],
  treeWinter: "#a89c8c",
  greenAutumn: "#c9b77a",
  greenWinter: "#c7cfc0",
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

test("route casings sit right below their route", () => {
  expect(
    beforeIdFor("route-cool-casing", ["osm", "route-fast", "route-cool"]),
  ).toBe("route-cool");
  expect(
    beforeIdFor("route-fast-casing", ["osm", "buildings", "route-fast"]),
  ).toBe("route-fast");
  expect(routeCasingPaint("#ffffff", 5.5)).toEqual({
    "line-color": "#ffffff",
    "line-width": 8.5,
  });
});

test("green, water and tree paint from the design system", () => {
  expect(greenPaint(colors)).toEqual({
    "fill-color": ["match", ["get", "kind"], "water", "#8cc4d8", "#9ccf8f"],
    "fill-opacity": ["match", ["get", "kind"], "water", 0.8, 0.45],
  });
  const t = treesPaint(colors, 49.14);
  expect(t["circle-color"]).toBe("#3f8f4a");
  expect(t["circle-opacity"]).toBe(0.7);
  expect(t["circle-radius"][0]).toBe("interpolate");
});

test("spring looks like summer", () => {
  expect(seasonLook(colors, "spring")).toEqual(seasonLook(colors, "summer"));
  expect(seasonLook(colors, "summer")).toEqual({
    crowns: ["#3f8f4a"],
    crownOpacity: 0.7,
    modelOpacity: 1,
    greenArea: "#9ccf8f",
    greenOpacity: 0.45,
  });
});

test("autumn: three warm crown colours, picked per tree, at the summer opacity", () => {
  const t = treesPaint(colors, 49.14, "autumn");
  expect(t["circle-color"]).toEqual([
    "match",
    ["get", "hue"],
    0,
    "#d9822b",
    1,
    "#c2452d",
    "#9a6b34",
  ]);
  expect(t["circle-opacity"]).toBe(0.7);
  expect(greenPaint(colors, "autumn")["fill-color"]).toEqual([
    "match",
    ["get", "kind"],
    "water",
    "#8cc4d8",
    "#c9b77a",
  ]);
});

test("winter: bare, muted crowns and paler green; water keeps its colour", () => {
  const t = treesPaint(colors, 49.14, "winter");
  expect(t["circle-color"]).toBe("#a89c8c");
  expect(t["circle-opacity"]).toBeLessThan(0.7);
  const g = greenPaint(colors, "winter");
  expect(g["fill-color"]).toEqual([
    "match",
    ["get", "kind"],
    "water",
    "#8cc4d8",
    "#c7cfc0",
  ]);
  expect(g["fill-opacity"]).toEqual([
    "match",
    ["get", "kind"],
    "water",
    0.8,
    0.3,
  ]);
});

test("3D trees stand above the flat crowns, below danger and the buildings", () => {
  expect(beforeIdFor("trees", ["osm", "tree-models"])).toBe("tree-models");
  expect(beforeIdFor("tree-models", ["osm", "danger", "buildings"])).toBe(
    "danger",
  );
  expect(beforeIdFor("tree-models", ["osm", "buildings"])).toBe("buildings");
});

test("the air layer goes above danger and below the buildings", () => {
  expect(beforeIdFor("air", ["osm", "shadows", "danger", "buildings"])).toBe(
    "buildings",
  );
  expect(beforeIdFor("danger", ["osm", "air"])).toBe("air");
});

test("air colours follow the PM2.5 rank and stay clear of danger and routes", () => {
  const p = airPaint();
  expect(p["line-color"]).toEqual([
    "interpolate",
    ["linear"],
    ["get", "pm_rank"],
    0,
    "#4c9a8a",
    0.5,
    "#e3c35a",
    1,
    "#8e3b8e",
  ]);
  expect(p["line-width"]).toBe(4);
  expect(p["line-opacity"]).toBe(0.8);
  // danger red and the route colours of the design system
  for (const taken of ["#d03b3b", "#0d366b", "#e8762b", "#f2b705"])
    expect(Object.values(AIR_COLORS)).not.toContain(taken);
});

test("the rain lies under every other data layer, so water and parks stay readable", () => {
  expect(beforeIdFor("rain", ["osm", "green", "danger"])).toBe("green");
  expect(beforeIdFor("air", ["osm", "rain", "buildings"])).toBe("buildings");
});
