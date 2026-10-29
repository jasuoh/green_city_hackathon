import { afterEach, expect, test, vi } from "vitest";
import type { LonLat, RouteResponse, RouteVariant } from "../api/types";
import {
  buildTrack,
  distanceText,
  turnText,
  cumulativeLength,
  headingAt,
  locate,
  M_PER_DEG_LAT,
  M_PER_DEG_LON,
  nearest,
  nextTurn,
  pointAt,
  shadeAt,
  simulation,
  SIM_SECONDS,
  pillKind,
  sunSummary,
} from "./navMath";

// Points given in metres east / north of a corner in Heilbronn
const O: LonLat = [9.2, 49.14];
const m = (east: number, north: number): LonLat => [
  O[0] + east / M_PER_DEG_LON,
  O[1] + north / M_PER_DEG_LAT,
];

function variant(
  edges: { coords: LonLat[]; shade: number }[],
  time_s = 100,
): RouteVariant {
  return {
    geojson: {
      type: "FeatureCollection",
      features: edges.map((e) => ({
        type: "Feature",
        properties: { shade: e.shade, danger: null },
        geometry: { type: "LineString", coordinates: e.coords },
      })),
    },
    length_m: 0,
    time_s,
    shade: 0.5,
    danger: null,
    measured_share: null,
  };
}

// 100 m east in shade, then 100 m north in sun
const L = variant([
  { coords: [m(0, 0), m(100, 0)], shade: 0.9 },
  { coords: [m(100, 0), m(100, 100)], shade: 0.1 },
]);

afterEach(() => vi.useRealTimers());

test("cumulative length in metres along the points", () => {
  const cum = cumulativeLength([m(0, 0), m(30, 0), m(30, 40)]);
  expect(cum).toHaveLength(3);
  expect(cum[1]).toBeCloseTo(30, 6);
  expect(cum[2]).toBeCloseTo(70, 6);
});

test("the track joins the edges without repeating their shared points", () => {
  const t = buildTrack(L);
  expect(t.coords).toHaveLength(3);
  expect(t.total).toBeCloseTo(200, 6);
  expect(t.shadeEnds.map((e) => Math.round(e.toM))).toEqual([100, 200]);
});

test("pointAt walks along the track and stays at its ends", () => {
  const t = buildTrack(L);
  const [lon, lat] = pointAt(t, 150);
  expect(lon).toBeCloseTo(m(100, 50)[0], 9);
  expect(lat).toBeCloseTo(m(100, 50)[1], 9);
  expect(pointAt(t, -5)).toEqual(t.coords[0]);
  expect(pointAt(t, 999)).toEqual(t.coords[2]);
});

test("nearest projects onto the track: distance along it and off it", () => {
  const t = buildTrack(L);
  const n = nearest(t, m(40, 8), -Infinity);
  expect(n.s).toBeCloseTo(40, 3);
  expect(n.d).toBeCloseTo(8, 3);
});

test("nearest does not jump back to an already walked parallel part", () => {
  // out 100 m east, 10 m north, back 100 m west, 10 m from the way out
  const t = buildTrack(
    variant([
      { coords: [m(0, 0), m(100, 0), m(100, 10), m(0, 10)], shade: 0.5 },
    ]),
  );
  const p = m(50, 4); // 4 m from the way out, 6 m from the way back
  expect(nearest(t, p, -Infinity).s).toBeCloseTo(50, 3); // the way out wins without history
  const back = nearest(t, p, 160 - 30); // already at 160 m (on the way back)
  expect(back.s).toBeCloseTo(160, 3);
  expect(back.d).toBeCloseTo(6, 3);
  expect(locate(t, p, 160).s).toBeCloseTo(160, 3);
});

test("locate falls back to the whole track when the way ahead is far", () => {
  const t = buildTrack(L);
  // at 190 m already, but the position is back at the start
  expect(locate(t, m(5, 1), 190).s).toBeCloseTo(5, 3);
});

test("heading is the direction of travel in degrees clockwise from north", () => {
  const t = buildTrack(L);
  expect(headingAt(t, 50)).toBeCloseTo(90, 6); // east
  expect(headingAt(t, 150)).toBeCloseTo(0, 6); // north
  // at and past the destination: still the last segment's direction, not the first one's
  expect(headingAt(t, 200)).toBeCloseTo(0, 6);
  expect(headingAt(t, 999)).toBeCloseTo(0, 6);
});

test("shade kind at a distance, with the strip's limits", () => {
  const t = buildTrack(L);
  expect(shadeAt(t, 10)).toBe("shade");
  expect(shadeAt(t, 150)).toBe("sun");
  expect(shadeAt(t, 500)).toBe("sun"); // past the end: the last edge
  const half = buildTrack(
    variant([{ coords: [m(0, 0), m(10, 0)], shade: 0.5 }]),
  );
  expect(shadeAt(half, 5)).toBe("half");
});

test("next turn: the maneuver ahead, its distance scaled to the route length", () => {
  const maneuvers = [
    { instruction: "Start", length_m: 50 },
    { instruction: "Links abbiegen", length_m: 50 },
    { instruction: "Ziel", length_m: 0 },
  ];
  // the maneuvers add up to 100 m, the track is 200 m: the turn is at 100 m of the track
  expect(nextTurn(maneuvers, 200, 0)).toEqual({
    inM: 100,
    instruction: "Links abbiegen",
  });
  expect(nextTurn(maneuvers, 200, 120)).toEqual({
    inM: 80,
    instruction: "Ziel",
  });
  expect(nextTurn(maneuvers, 200, 199)).toBeNull();
  expect(nextTurn([], 200, 0)).toBeNull();
});

test("the simulation walks the track in SIM_SECONDS, one step a second, and stops", () => {
  vi.useFakeTimers();
  const t = buildTrack(L);
  const seen: LonLat[] = [];
  const stop = simulation(t, (p) => seen.push(p));
  expect(seen).toEqual([t.coords[0]]);
  vi.advanceTimersByTime(1000);
  expect(nearest(t, seen[1], -Infinity).s).toBeCloseTo(200 / SIM_SECONDS, 6);
  vi.advanceTimersByTime((SIM_SECONDS + 5) * 1000);
  expect(seen.at(-1)).toEqual(t.coords[2]); // stays at the destination
  const count = seen.length;
  stop();
  vi.advanceTimersByTime(5000);
  expect(seen).toHaveLength(count);
});

test("distances left: 10 m steps under a km, km with one decimal above", () => {
  expect(distanceText(123, "de")).toBe("120 m");
  expect(distanceText(1234, "de")).toBe("1,2 km");
  expect(distanceText(1234, "en")).toBe("1.2 km");
});

test("next-turn text per language; none without a turn", () => {
  const turn = { inM: 118, instruction: "Links abbiegen auf die Allee." };
  expect(turnText(turn, "de")).toBe("In 120 m: Links abbiegen auf die Allee.");
  expect(turnText({ ...turn, instruction: "Turn left." }, "en")).toBe(
    "In 120 m: Turn left.",
  );
  expect(turnText(null, "de")).toBe("");
});

function routeAt(
  time: string,
  elevation: number,
  season: RouteResponse["season"] = "summer",
): RouteResponse {
  const v = { ...variant([]), shade: 0.75 };
  return {
    time,
    mode: "walk",
    season,
    sun: { elevation, azimuth: 270 },
    fastest: v,
    cool_safe: v,
  };
}

test("by day the summary line gives the route's shade share and the shadows' time", () => {
  expect(sunSummary(routeAt("2026-07-01T15:00", 45), "de")).toEqual({
    night: false,
    line: "75 % der Route im Schatten · Schatten für 15:00 Uhr",
  });
});

test("in winter by day it gives the share in sun instead", () => {
  expect(sunSummary(routeAt("2026-01-10T13:00", 15, "winter"), "en")).toEqual({
    night: false,
    line: "25% of the route in sun · Shadows for 1:00 pm",
  });
});

test("after sunset it says night, with no shade share", () => {
  expect(sunSummary(routeAt("2026-07-01T23:00", -12), "de")).toEqual({
    night: true,
    line: "Nachts · 23:00 Uhr",
  });
  expect(sunSummary(routeAt("2026-01-10T21:00", -40, "winter"), "en")).toEqual({
    night: true,
    line: "Night · 9:00 pm",
  });
});

test("the pill: off the route first, then night, else shade or sun here", () => {
  expect(pillKind(12, true, "sun")).toBe("off");
  expect(pillKind(null, true, "sun")).toBe("night");
  expect(pillKind(null, false, "half")).toBe("half");
});
