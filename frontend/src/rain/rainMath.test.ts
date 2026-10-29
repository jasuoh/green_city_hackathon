import { expect, test } from "vitest";
import type { Radar } from "../api/types";
import type { Track } from "../nav/navMath";
import {
  bestDeparture,
  departures,
  frameIndex,
  rainAt,
  rainOnTheWay,
  rainSoon,
  routeRain,
} from "./rainMath";

const T0 = Date.parse("2026-10-29T09:00:00Z");
const MIN = 60_000;

/** A 10 × 10 grid over lon 0…10 and lat 0…10 (1° per cell), `n` frames 5 minutes apart. */
function radar(
  n: number,
  cell: (frame: number, row: number, col: number) => number,
): Radar {
  return {
    frames: Array.from({ length: n }, (_, f) => ({
      time: new Date(T0 + f * 5 * MIN).toISOString(),
      mm_h: Array.from({ length: 10 }, (_, r) =>
        Array.from({ length: 10 }, (_, c) => cell(f, r, c)),
      ),
    })),
    corners: [
      [0, 10],
      [10, 10],
      [10, 0],
      [0, 0],
    ],
    rows: 10,
    cols: 10,
    attribution: "Datenbasis: Deutscher Wetterdienst (via Bright Sky)",
    demo: false,
  };
}

/** A straight track along lat 5.5 from lon 0.5 to lon 9.5 (the 9.0° stand for 900 m). */
const track: Track = {
  coords: [
    [0.5, 5.5],
    [9.5, 5.5],
  ],
  cum: [0, 900],
  total: 900,
  shadeEnds: [{ toM: 900, shade: 0.5 }],
};

test("rain at a point is the value of its grid cell; rows run from north to south", () => {
  const r = radar(1, (_, row, col) => row * 10 + col);
  expect(rainAt(r, 0, [0.5, 9.5])).toBe(0); // north-west corner: row 0, col 0
  expect(rainAt(r, 0, [3.5, 9.5])).toBe(3);
  expect(rainAt(r, 0, [0.5, 0.5])).toBe(90); // south-west: last row
  expect(rainAt(r, 0, [20, 5])).toBe(0); // outside the grid: no data, no rain
});

test("the frame of a moment: the 5 minutes it falls into, none outside the radar's window", () => {
  const r = radar(3, () => 0);
  expect(frameIndex(r, T0)).toBe(0);
  expect(frameIndex(r, T0 + 7 * MIN)).toBe(1);
  expect(frameIndex(r, T0 + 14 * MIN)).toBe(2);
  expect(frameIndex(r, T0 + 15 * MIN)).toBe(-1);
  expect(frameIndex(r, T0 - MIN)).toBe(-1);
});

test("dry radar: the route stays dry", () => {
  const rain = routeRain(
    radar(6, () => 0),
    track,
    20 * 60,
    T0,
  );
  expect(rain).toEqual({
    wetAtM: null,
    wetInMin: null,
    wetMinutes: 0,
    peak: 0,
    covered: true,
  });
});

test("rain on the east half from the third frame: wet at the time we get there", () => {
  // 20 minutes for 900 m: the east half (lon > 5) is reached after 10 minutes, frame 2
  const r = radar(6, (f, _r, col) => (f >= 2 && col >= 5 ? 4 : 0));
  const rain = routeRain(r, track, 20 * 60, T0);
  expect(rain.wetAtM).toBeGreaterThanOrEqual(450);
  expect(rain.wetAtM).toBeLessThanOrEqual(500);
  expect(rain.wetInMin).toBe(10);
  expect(rain.wetMinutes).toBeGreaterThanOrEqual(9);
  expect(rain.wetMinutes).toBeLessThanOrEqual(10);
  expect(rain.peak).toBe(4);
});

test("drizzle under 0.5 mm/h does not count as rain", () => {
  const rain = routeRain(
    radar(6, () => 0.3),
    track,
    20 * 60,
    T0,
  );
  expect(rain.wetAtM).toBeNull();
});

test("a walk longer than the radar's window is marked as not covered", () => {
  const rain = routeRain(
    radar(2, () => 0),
    track,
    20 * 60,
    T0,
  );
  expect(rain.covered).toBe(false);
});

test("departures every 15 minutes inside the window, the earliest dry one is the best", () => {
  // rain everywhere for the first 30 minutes, then dry; 25 frames = 2 hours
  const r = radar(25, (f) => (f < 6 ? 3 : 0));
  const slots = departures(r, track, 10 * 60, T0);
  expect(slots.map((s) => (s.time - T0) / MIN)).toEqual([
    0, 15, 30, 45, 60, 75, 90, 105,
  ]);
  expect(slots[0].rain.wetMinutes).toBeGreaterThan(0);
  expect(slots[2].rain.wetMinutes).toBe(0);
  expect(bestDeparture(slots)?.time).toBe(T0 + 30 * MIN);
});

test("no dry departure: the one with the least rain; nothing when the window is empty", () => {
  const r = radar(25, (f) => (f < 12 ? 6 : 1));
  const best = bestDeparture(departures(r, track, 10 * 60, T0));
  expect(best?.time).toBeGreaterThanOrEqual(T0 + 60 * MIN);
  expect(bestDeparture([])).toBeNull();
});

test("rain at a place: now, from a later frame, or not in the radar's window", () => {
  const r = radar(25, (f, _r, col) => (f >= 4 && col >= 5 ? 2 : 0));
  expect(rainSoon(r, T0, [7.5, 5.5])).toEqual({
    now: false,
    from: T0 + 20 * MIN,
  });
  expect(rainSoon(r, T0 + 30 * MIN, [7.5, 5.5])).toEqual({
    now: true,
    from: null,
  });
  expect(rainSoon(r, T0, [1.5, 5.5])).toEqual({ now: false, from: null });
  expect(rainSoon(r, T0 + 3 * 60 * MIN, [7.5, 5.5])).toBeNull();
});

test("rain on the way: on the straight line at the time you get there", () => {
  // a city-sized grid (0.1° square, about 7 × 11 km); rain on its east half from 20 minutes
  const r = {
    ...radar(25, (f, _r, col) => (f >= 4 && col >= 5 ? 2 : 0)),
    corners: [
      [0, 0.1],
      [0.1, 0.1],
      [0.1, 0],
      [0, 0],
    ] as [number, number][],
  };
  const west: [number, number] = [0.015, 0.055];
  const east: [number, number] = [0.075, 0.055];
  // about 4.4 km: on foot the east half is reached after about 40 minutes, in the rain
  expect(rainOnTheWay(r, T0, west, east, "walk")).toBe(true);
  expect(rainOnTheWay(r, T0, west, west, "walk")).toBe(false);
  expect(rainOnTheWay(r, T0, east, east, "bike")).toBe(false); // dry for the first minutes
  expect(rainOnTheWay(r, T0 + 30 * MIN, east, east, "bike")).toBe(true);
  expect(rainOnTheWay(r, T0 - 60 * MIN, east, east, "walk")).toBe(false); // outside the window
});
