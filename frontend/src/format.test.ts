import { expect, test } from "vitest";
import { formatDistance, formatDuration, formatShare } from "./format";

test("distance in km with one decimal, per language", () => {
  expect(formatDistance(2900, "de")).toBe("2,9 km");
  expect(formatDistance(2900, "en")).toBe("2.9 km");
});

test("distance under 1000 m in whole metres", () => {
  expect(formatDistance(850, "de")).toBe("850 m");
  expect(formatDistance(850.4, "en")).toBe("850 m");
  expect(formatDistance(999.6, "de")).toBe("1,0 km");
});

test("duration in whole minutes", () => {
  expect(formatDuration(35 * 60, "de")).toBe("35 min");
  expect(formatDuration(35 * 60 + 20, "en")).toBe("35 min");
});

test("share in percent, German with a space", () => {
  expect(formatShare(0.83, "de")).toBe("83 %");
  expect(formatShare(0.83, "en")).toBe("83%");
});
