import { expect, test } from "vitest";
import { mapSeason, seasonOf } from "./season";

test("meteorological seasons, including the month borders", () => {
  expect(seasonOf("2026-02-28")).toBe("winter");
  expect(seasonOf("2026-03-01")).toBe("spring");
  expect(seasonOf("2026-05-31")).toBe("spring");
  expect(seasonOf("2026-06-01")).toBe("summer");
  expect(seasonOf("2026-08-31")).toBe("summer");
  expect(seasonOf("2026-09-01")).toBe("autumn");
  expect(seasonOf("2026-11-30")).toBe("autumn");
  expect(seasonOf("2026-12-01")).toBe("winter");
  expect(seasonOf("2027-01-15")).toBe("winter");
});

test("an invalid or missing date is summer", () => {
  for (const d of ["", "2026-13-01", "2026-00-10", "yesterday"])
    expect(seasonOf(d)).toBe("summer");
});

test("the winter toggle wins over the date", () => {
  expect(mapSeason("2026-07-15", "winter")).toBe("winter");
  expect(mapSeason("2026-10-29", "summer")).toBe("autumn");
  expect(mapSeason("2026-07-15", "summer")).toBe("summer");
});
