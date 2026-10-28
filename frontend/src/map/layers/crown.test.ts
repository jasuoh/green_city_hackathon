import { expect, test } from "vitest";
import { crownRadius, pixelsPerMetre } from "./crown";

test("pixels per metre: 512 px tiles over the earth's circumference, doubling per zoom", () => {
  // at the equator, zoom 0: 512 px for 40,075,016.686 m
  expect(pixelsPerMetre(0, 0)).toBeCloseTo(512 / 40075016.686, 12);
  expect(pixelsPerMetre(16, 49.14)).toBeCloseTo(
    2 * pixelsPerMetre(15, 49.14),
    12,
  );
  // a metre is wider on screen further north (cos(60°) = 0.5)
  expect(pixelsPerMetre(15, 60)).toBeCloseTo(2 * pixelsPerMetre(15, 0), 12);
});

test("an 8 m crown at zoom 18 in Heilbronn is about 41 px wide", () => {
  // 0.2986 m/px at the equator at zoom 18 with 512 px tiles, × cos(49.14°) = 0.1954 m/px
  expect(8 * pixelsPerMetre(18, 49.14)).toBeCloseTo(40.95, 1);
});

test("the crown radius grows with the zoom from the crown diameter", () => {
  const r = crownRadius(49.14);
  expect(r.slice(0, 3)).toEqual(["interpolate", ["exponential", 2], ["zoom"]]);
  expect(r[3]).toBe(15);
  expect(r[4]).toEqual([
    "*",
    ["get", "crown_d"],
    pixelsPerMetre(15, 49.14) / 2,
  ]);
  expect(r[5]).toBe(22);
  expect(r[6]).toEqual([
    "*",
    ["get", "crown_d"],
    pixelsPerMetre(22, 49.14) / 2,
  ]);
});
