import { expect, test } from "vitest";
import { initialState } from "../app/state";
import { routeRequest } from "./useRoute";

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

test("no request when start and destination are the same spot", () => {
  expect(routeRequest({ ...base, start: hbf, end: { ...hbf } })).toBeNull();
});
