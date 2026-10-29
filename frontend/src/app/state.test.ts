import { afterEach, expect, test, vi } from "vitest";
import type { Place, RouteResponse } from "../api/types";
import { dangerShown, initialState, reducer } from "./state";

const TODAY = "2026-07-15";
const bahnhof: Place = { label: "Hauptbahnhof", lon: 9.2073, lat: 49.1425 };
const route = {
  time: `${TODAY}T15:00`,
  sun: { elevation: 57, azimuth: 230 },
} as RouteResponse;

afterEach(() => vi.unstubAllGlobals());

test("the defaults of the shell", () => {
  vi.stubGlobal("navigator", { language: "de-DE" });
  expect(initialState(TODAY)).toEqual({
    start: null,
    end: null,
    mode: "bike",
    date: TODAY,
    time: "15:00",
    routeTime: "15:00",
    season: "summer",
    theme: "auto",
    language: "de",
    layers: {
      buildings: true,
      shadows: true,
      danger: true,
      trees: true,
      green: true,
      air: false,
      rain: false,
    },
    route: null,
    sunElevation: null,
    playing: false,
    radar: null,
    rainFrame: null,
  });
});

test("an English browser starts in English, anything else in German", () => {
  vi.stubGlobal("navigator", { language: "en-GB" });
  expect(initialState(TODAY).language).toBe("en");
  vi.stubGlobal("navigator", { language: "fr-FR" });
  expect(initialState(TODAY).language).toBe("de");
});

test("setStart and setEnd store the place", () => {
  const s = reducer(initialState(TODAY), { type: "setStart", place: bahnhof });
  expect(s.start).toBe(bahnhof);
  expect(s.end).toBeNull();
  expect(reducer(s, { type: "setEnd", place: bahnhof }).end).toBe(bahnhof);
});

test("clearTrip forgets start, destination and route; the rest stays", () => {
  let s = initialState(TODAY);
  s = reducer(s, { type: "setStart", place: bahnhof });
  s = reducer(s, { type: "setEnd", place: { ...bahnhof, lon: 9.22 } });
  s = reducer(s, { type: "setMode", mode: "walk" });
  s = reducer(s, { type: "setRoute", route });
  const cleared = reducer(s, { type: "clearTrip" });
  expect(cleared).toEqual({
    ...s,
    start: null,
    end: null,
    route: null,
    sunElevation: null,
  });
});

test("toggleWinter twice returns to summer", () => {
  const once = reducer(initialState(TODAY), { type: "toggleWinter" });
  expect(once.season).toBe("winter");
  expect(reducer(once, { type: "toggleWinter" }).season).toBe("summer");
});

test("setRoute stores the sun elevation of the answer", () => {
  const s = reducer(initialState(TODAY), { type: "setRoute", route });
  expect(s.route).toBe(route);
  expect(s.sunElevation).toBe(57);
  expect(reducer(s, { type: "setRoute", route: null }).sunElevation).toBeNull();
});

test("a new time or date forgets the elevation of the older route", () => {
  const s = reducer(initialState(TODAY), { type: "setRoute", route });
  const later = reducer(s, { type: "setTime", time: "22:30" });
  expect(later.time).toBe("22:30");
  expect(later.sunElevation).toBeNull();
  expect(
    reducer(s, { type: "setDate", date: "2026-12-21" }).sunElevation,
  ).toBeNull();
});

test("dragging moves the shown time only; setting it moves the route time too", () => {
  const s = reducer(initialState(TODAY), {
    type: "previewTime",
    time: "18:45",
  });
  expect([s.time, s.routeTime]).toEqual(["18:45", "15:00"]);
  const set = reducer(s, { type: "setTime", time: "19:00" });
  expect([set.time, set.routeTime]).toEqual(["19:00", "19:00"]);
});

test("a late commit asks for the route but leaves the slider where it was dragged to", () => {
  let s = reducer(initialState(TODAY), { type: "previewTime", time: "18:00" });
  s = reducer(s, { type: "previewTime", time: "19:30" }); // dragging again
  s = reducer(s, { type: "commitTime", time: "18:00" }); // the earlier release
  expect([s.time, s.routeTime]).toEqual(["19:30", "18:00"]);
});

test("an answer for an older time arriving late does not set the elevation", () => {
  const s = reducer(initialState(TODAY), { type: "setTime", time: "22:30" });
  const late = reducer(s, { type: "setRoute", route });
  expect(late.route).toBe(route);
  expect(late.sunElevation).toBeNull();
});

test("toggleLayer switches one layer only", () => {
  const s = reducer(initialState(TODAY), {
    type: "toggleLayer",
    layer: "danger",
  });
  expect(s.layers.danger).toBe(false);
  expect(s.layers.buildings).toBe(true);
});

test("mode, theme and language", () => {
  let s = reducer(initialState(TODAY), { type: "setMode", mode: "walk" });
  s = reducer(s, { type: "setTheme", theme: "dark" });
  s = reducer(s, { type: "setLanguage", language: "en" });
  expect([s.mode, s.theme, s.language]).toEqual(["walk", "dark", "en"]);
});

test("the play button's state is on or off, nothing else changes", () => {
  const s = initialState(TODAY);
  const on = reducer(s, { type: "setPlaying", playing: true });
  expect(on.playing).toBe(true);
  expect({ ...on, playing: false }).toEqual(s);
  expect(reducer(on, { type: "setPlaying", playing: false }).playing).toBe(
    false,
  );
});

test("a radar frame played stays until the slider moves", () => {
  const s = reducer(initialState("2026-10-29"), {
    type: "setRainFrame",
    frame: 4,
  });
  expect(s.rainFrame).toBe(4);
  expect(reducer(s, { type: "setPlaying", playing: false }).rainFrame).toBe(4);
  expect(
    reducer(s, { type: "previewTime", time: "10:00" }).rainFrame,
  ).toBeNull();
  expect(reducer(s, { type: "setTime", time: "10:00" }).rainFrame).toBeNull();
});

test("switching the rain layer off ends the radar's play", () => {
  let s = reducer(initialState("2026-10-29"), {
    type: "toggleLayer",
    layer: "rain",
  });
  s = reducer(s, { type: "setRainFrame", frame: 3 });
  s = reducer(s, { type: "setPlaying", playing: true });
  s = reducer(s, { type: "toggleLayer", layer: "rain" });
  expect(s).toMatchObject({ playing: false, rainFrame: null });
  // the day's play goes on when another layer is switched
  const day = reducer(initialState("2026-10-29"), {
    type: "setPlaying",
    playing: true,
  });
  expect(reducer(day, { type: "toggleLayer", layer: "rain" }).playing).toBe(
    true,
  );
});

test("a new time or date during the radar's play ends it; the day's play goes on", () => {
  const rainPlay = reducer(
    reducer(initialState("2026-10-29"), { type: "setRainFrame", frame: 3 }),
    { type: "setPlaying", playing: true },
  );
  for (const action of [
    { type: "setTime", time: "11:00" },
    { type: "previewTime", time: "11:00" },
    { type: "setDate", date: "2026-10-30" },
  ] as const)
    expect(reducer(rainPlay, action)).toMatchObject({
      playing: false,
      rainFrame: null,
    });
  const dayPlay = reducer(initialState("2026-10-29"), {
    type: "setPlaying",
    playing: true,
  });
  expect(reducer(dayPlay, { type: "previewTime", time: "11:00" }).playing).toBe(
    true,
  );
});

test("danger spots show only with a bike route: the sensor bikes measured only bike streets", () => {
  const s = initialState("2026-07-15");
  expect(dangerShown(s)).toBe(false); // the start screen stays calm
  const bike = { ...s, route: { ...route, mode: "bike" } as RouteResponse };
  expect(dangerShown(bike)).toBe(true);
  expect(
    dangerShown({ ...bike, route: { ...bike.route!, mode: "walk" } }),
  ).toBe(false);
  // the legend switch still turns them off
  expect(
    dangerShown({ ...bike, layers: { ...bike.layers, danger: false } }),
  ).toBe(false);
});
