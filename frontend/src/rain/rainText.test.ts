import { expect, test } from "vitest";
import {
  berlinClock,
  berlinDate,
  navRainText,
  rainLine,
  slotChips,
  withRadar,
} from "./rainText";
import type { Departure, RouteRain } from "./rainMath";

const dry: RouteRain = {
  wetAtM: null,
  wetInMin: null,
  wetMinutes: 0,
  peak: 0,
  covered: true,
};

test("the route card's rain line: dry, rain later on the way, rain at the start", () => {
  expect(rainLine(dry, "de")).toBe("Trocken bis zum Ziel");
  expect(rainLine(dry, "en")).toBe("Dry all the way");
  const later = { ...dry, wetAtM: 1240, wetInMin: 15, wetMinutes: 6, peak: 3 };
  expect(rainLine(later, "de")).toBe("Regen in 15 min ab 1,2 km");
  expect(rainLine(later, "en")).toBe("Rain in 15 min from 1.2 km");
  expect(rainLine({ ...later, wetAtM: 0, wetInMin: 0 }, "de")).toBe(
    "Regen schon am Start",
  );
  expect(rainLine({ ...dry, covered: false }, "de")).toBe(
    "Trocken, soweit das Radar reicht",
  );
});

test("a moment as the date in Heilbronn: after 23:00 UTC it is the next day in winter", () => {
  expect(berlinDate(Date.parse("2026-10-29T22:59:00Z"))).toBe("2026-10-29");
  expect(berlinDate(Date.parse("2026-10-29T23:05:00Z"))).toBe("2026-10-30");
});

test("a moment as the clock in Heilbronn", () => {
  expect(berlinClock(Date.parse("2026-10-29T09:15:00Z"))).toBe("10:15"); // CET
  expect(berlinClock(Date.parse("2026-07-01T09:15:00Z"))).toBe("11:15"); // CEST
});

test("departure chips: Heilbronn clock, dry or wet, the best one marked, only slider times", () => {
  const at = (iso: string, wetMinutes: number): Departure => ({
    time: Date.parse(iso),
    rain: { ...dry, wetMinutes, wetAtM: wetMinutes ? 0 : null },
  });
  const chips = slotChips([
    at("2026-10-29T09:07:00Z", 4), // 10:07: not a slider time
    at("2026-10-29T09:15:00Z", 4),
    at("2026-10-29T09:30:00Z", 0),
    at("2026-10-29T20:15:00Z", 0), // 21:15: after the slider's last time
  ]);
  expect(chips).toEqual([
    { time: "10:15", dry: false, best: false },
    { time: "10:30", dry: true, best: true },
  ]);
});

test("the radar overrides the hourly forecast for the weather line while it sees the time", () => {
  const w = {
    time: "10:00",
    cloud_cover: 73,
    precipitation_mm: 0,
    precipitation_probability: 10,
    rain_from: null,
    source: "DWD",
  };
  const dry = { now: false, from: null };
  expect(withRadar(w, null, "12:00")).toBe(w);
  expect(
    withRadar(w, { now: true, from: null }, "12:00").precipitation_mm,
  ).toBeGreaterThan(0.2);
  const later = { now: false, from: Date.parse("2026-10-29T09:35:00Z") };
  expect(withRadar(w, later, "12:00").rain_from).toBe("10:35");
  const wet = { ...w, precipitation_mm: 2, precipitation_probability: 80 };
  expect(withRadar(wet, dry, "12:00")).toMatchObject({
    precipitation_mm: 0,
    precipitation_probability: null,
  });
  // the radar sees two hours at most: the hourly forecast's rain after that stays, inside it goes
  expect(withRadar({ ...w, rain_from: "13:00" }, dry, "12:00").rain_from).toBe(
    "13:00",
  );
  expect(
    withRadar({ ...w, rain_from: "11:00" }, dry, "12:00").rain_from,
  ).toBeNull();
});

test("the rain note while walking: here, or how far and how soon", () => {
  expect(navRainText({ inM: 0, inMin: 0 }, "de")).toBe("Hier regnet es");
  expect(navRainText({ inM: 600, inMin: 3 }, "de")).toBe(
    "Regen in 3 min, nach 600 m",
  );
  expect(navRainText({ inM: 80, inMin: 0 }, "en")).toBe(
    "Rain in 1 min, after 80 m",
  );
});
