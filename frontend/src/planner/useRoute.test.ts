import { expect, test } from "vitest";
import type { Radar } from "../api/types";
import { initialState } from "../app/state";
import { rainRequest, routeRequest } from "./useRoute";

const hbf = { label: "Hauptbahnhof", lon: 9.2073, lat: 49.1425 };
const park = { label: "Pfühlpark", lon: 9.2372, lat: 49.1497 };
const base = initialState("2026-07-15");

test("no request until start and destination are set", () => {
  expect(routeRequest(base)).toBeNull();
  expect(routeRequest({ ...base, start: hbf })).toBeNull();
  expect(routeRequest({ ...base, end: park })).toBeNull();
});

test("builds time from date and time and carries mode and season", () => {
  const q = routeRequest({
    ...base,
    start: hbf,
    end: park,
    mode: "walk",
    season: "winter",
    time: "17:45", // the slider while dragging; the route uses the released time
    routeTime: "17:30",
  });
  expect(q).toEqual({
    from: [9.2073, 49.1425],
    to: [9.2372, 49.1497],
    time: "2026-07-15T17:30",
    season: "winter",
    mode: "walk",
  });
});

test("catalogue display translations do not change route coordinates", () => {
  const selectedRathaus = {
    ...hbf,
    catalogueId: "rathaus",
    catalogueNames: { de: "Rathaus", en: "Town hall" },
  };
  expect(routeRequest({ ...base, start: selectedRathaus, end: park })).toEqual(
    routeRequest({ ...base, start: hbf, end: park }),
  );
});

test("rain on the way when leaving: the route asks for cover", () => {
  // 17:30 in Heilbronn on 2026-07-15 is 15:30 UTC; one frame of rain over the whole city
  const radar = (mm: number): Radar => ({
    frames: [{ time: "2026-07-15T15:30:00+00:00", mm_h: [[mm]] }],
    corners: [
      [9.1, 49.2],
      [9.3, 49.2],
      [9.3, 49.1],
      [9.1, 49.1],
    ],
    rows: 1,
    cols: 1,
    attribution: "",
    demo: true,
  });
  const q = routeRequest({
    ...base,
    start: hbf,
    end: park,
    routeTime: "17:30",
  })!;
  expect(rainRequest(q, radar(4))).toBe(true);
  expect(rainRequest(q, radar(0))).toBe(false);
  expect(rainRequest({ ...q, time: "2026-07-15T12:00" }, radar(4))).toBe(false);
  // the request itself does not depend on the radar, so a refresh does not end a walk
  expect(
    routeRequest({ ...base, start: hbf, end: park, radar: radar(4) }),
  ).toEqual(routeRequest({ ...base, start: hbf, end: park }));
});

test("no request when start and destination are the same spot", () => {
  expect(routeRequest({ ...base, start: hbf, end: { ...hbf } })).toBeNull();
});
