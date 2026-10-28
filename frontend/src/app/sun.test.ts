import { expect, test } from "vitest";
import { sunElevation, sunPosition } from "./sun";

// Reference values: pvlib in the backend (shademap.live.sun_position) at the Marktplatz.
const MARKTPLATZ = [9.2193, 49.1417] as const;
const at = (time: string) => sunElevation(time, ...MARKTPLATZ);

test("sun elevation in Heilbronn", () => {
  expect(at("2026-07-15T15:00")).toBeCloseTo(57.0, 0); // pipeline log: 57.0°
  expect(at("2026-07-15T23:30")).toBeLessThan(0);
});

test("matches pvlib within half a degree over the year", () => {
  const reference: [string, number][] = [
    ["2026-07-15T13:30", 62.34],
    ["2026-12-21T12:30", 17.44],
    ["2026-07-15T23:30", -14.63],
    ["2026-10-28T18:00", -8.9],
    ["2026-07-15T21:00", 2.62],
  ];
  for (const [time, elevation] of reference) {
    expect(Math.abs(at(time) - elevation), time).toBeLessThan(0.5);
  }
});

test("local time switches between CET and CEST", () => {
  // 29 March 2026 is the first day of summer time: 08:00 is one hour earlier in UTC
  expect(Math.abs(at("2026-03-28T08:00") - 17.18)).toBeLessThan(0.5); // CET
  expect(Math.abs(at("2026-03-29T08:00") - 7.92)).toBeLessThan(0.5); // CEST
});

test("dusk in October: light at 17:00, dark at 18:00", () => {
  expect(at("2026-10-28T17:00")).toBeGreaterThan(0);
  expect(at("2026-10-28T18:00")).toBeLessThan(0);
});

test("sun azimuth matches pvlib within a degree: east in the morning, south at noon, west later", () => {
  const reference: [string, number][] = [
    ["2026-07-15T08:00", 81.04],
    ["2026-07-15T13:00", 165.57],
    ["2026-10-28T15:00", 224.21],
    ["2026-12-21T12:00", 174.92],
  ];
  for (const [time, azimuth] of reference) {
    const sun = sunPosition(time, ...MARKTPLATZ);
    expect(Math.abs(sun.azimuth - azimuth), time).toBeLessThan(1);
    expect(sun.elevation).toBe(at(time));
  }
});
