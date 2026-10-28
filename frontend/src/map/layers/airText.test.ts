import { expect, test } from "vitest";
import { airText } from "./airText";

test("the hover text names the value in the chosen language", () => {
  expect(airText(14.2, "de")).toBe(
    "Feinstaub PM2.5: 14,2 µg/m³ (gemessen von Sensor-Rädern)",
  );
  expect(airText(14.2, "en")).toBe(
    "Fine dust PM2.5: 14.2 µg/m³ (measured by sensor bikes)",
  );
});

test("whole values keep one decimal", () => {
  expect(airText(3, "de")).toContain("3,0 µg/m³");
});
