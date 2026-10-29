import { expect, test } from "vitest";
import { de } from "../i18n/de";
import { en } from "../i18n/en";
import { ROWS } from "./Legend";

test("the legend explains water right after the green areas it is drawn with", () => {
  const swatches = ROWS.map((row) => row.swatch);
  expect(swatches.indexOf("water")).toBe(swatches.indexOf("green") + 1);
});

test("the water row has no switch of its own: it belongs to the green layer", () => {
  expect(ROWS.find((row) => row.swatch === "water")).toEqual({
    swatch: "water",
    label: "legendWater",
  });
});

test("the water row is translated", () => {
  expect(de.legendWater).toBe("Gewässer");
  expect(en.legendWater).toBe("Water");
});
