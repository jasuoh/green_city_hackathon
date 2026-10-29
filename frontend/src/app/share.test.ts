import { expect, test } from "vitest";
import { fromQuery, toQuery } from "./share";
import { initialState } from "./state";

const base = { ...initialState("2026-10-29"), language: "de" as const };
const hbf = {
  label: "Hauptbahnhof",
  lon: 9.20726,
  lat: 49.14246,
  catalogueId: "hbf",
  catalogueNames: { de: "Hauptbahnhof", en: "Main station" },
};
const park = { label: "Pfühlpark", lon: 9.24219, lat: 49.14128 };
const point = { label: "", lon: 9.2193, lat: 49.1417 }; // a map click

test("toQuery writes the planned route", () => {
  const q = toQuery({
    ...base,
    start: hbf,
    end: park,
    mode: "walk",
    routeTime: "16:30",
    season: "winter",
    language: "en",
  });
  expect(Object.fromEntries(new URLSearchParams(q))).toEqual({
    from: "9.20726,49.14246",
    fromName: "Main station",
    to: "9.24219,49.14128",
    toName: "Pfühlpark",
    mode: "walk",
    date: "2026-10-29",
    time: "16:30",
    winter: "1",
    lang: "en",
  });
});

test("round trip: the link opens the same route", () => {
  const planned = {
    ...base,
    start: hbf,
    end: point,
    mode: "walk" as const,
    time: "09:15",
    routeTime: "09:15",
    season: "winter" as const,
  };
  const opened = fromQuery(toQuery(planned), base);
  expect(opened.start).toEqual({
    label: "Hauptbahnhof",
    lon: 9.20726,
    lat: 49.14246,
  });
  expect(opened.end).toEqual(point); // shown as "Punkt auf der Karte"
  expect(opened.mode).toBe("walk");
  expect([opened.time, opened.routeTime]).toEqual(["09:15", "09:15"]);
  expect(opened.season).toBe("winter");
  expect(opened.date).toBe("2026-10-29");
});

test("coordinates are rounded to 5 decimals (about 1 m)", () => {
  const q = toQuery({ ...base, start: { ...park, lon: 9.242194999 } });
  expect(new URLSearchParams(q).get("from")).toBe("9.24219,49.14128");
});

test("nothing is written before a place is chosen", () => {
  expect(toQuery(base)).toBe("");
  const q = new URLSearchParams(toQuery({ ...base, end: park }));
  expect(q.has("from")).toBe(false);
  expect(q.has("winter")).toBe(false);
  expect(q.get("lang")).toBe("de");
});

test("names stay plain text, whatever they contain", () => {
  const odd = { ...park, label: 'A & B #1 = <script>"x"</script>' };
  expect(fromQuery(toQuery({ ...base, end: odd }), base).end).toEqual(odd);
});

test("a name of only spaces is a map point", () => {
  expect(
    fromQuery("?from=9.2073,49.1425&fromName=%20%20", base).start?.label,
  ).toBe("");
});

test("an empty query keeps the defaults", () => {
  expect(fromQuery("", base)).toEqual(base);
});

test("bad values fall back to the defaults without errors", () => {
  const opened = fromQuery(
    "?from=abc&to=13.4,52.5&mode=car&date=2026-13-40&time=25:00&winter=yes&lang=fr",
    base,
  );
  expect(opened).toEqual(base);
});

test("a time between the slider's 15-minute steps is not taken", () => {
  expect(fromQuery("?time=10:07", base).time).toBe(base.time);
  expect(fromQuery("?time=05:00", base).time).toBe(base.time);
  expect(fromQuery("?time=21:00", base).time).toBe("21:00");
});

test("a very long name is cut, not refused", () => {
  const opened = fromQuery(
    `?from=9.2073,49.1425&fromName=${"x".repeat(500)}`,
    base,
  );
  expect(opened.start?.label).toHaveLength(200);
});

test("the language from the link wins", () => {
  expect(fromQuery("?lang=en", base).language).toBe("en");
});

test("the rain demo stays in the link, also before a place is chosen", () => {
  expect(toQuery(base, true)).toBe("rain=demo");
  const q = new URLSearchParams(
    toQuery({ ...base, start: hbf, end: park }, true),
  );
  expect(q.get("rain")).toBe("demo");
  expect(q.get("from")).toBe("9.20726,49.14246");
  expect(
    new URLSearchParams(toQuery({ ...base, start: hbf })).has("rain"),
  ).toBe(false);
});

test("a demo link opens today at the demo's time, also an older one with date and time", () => {
  const s = fromQuery(
    "?rain=demo&date=2020-01-01&time=06:00&from=9.20726,49.14246&mode=walk",
    base,
  );
  expect(s).toMatchObject({
    date: base.date,
    time: base.time,
    routeTime: base.routeTime,
  });
  expect(s.mode).toBe("walk");
  expect(s.start?.lon).toBe(9.20726);
});

test("a demo link carries the places and settings, but no date or time", () => {
  const planned = {
    ...base,
    start: hbf,
    end: park,
    mode: "walk" as const,
    season: "winter" as const,
    language: "en" as const,
  };
  const q = new URLSearchParams(toQuery(planned, true));
  expect(q.has("date")).toBe(false);
  expect(q.has("time")).toBe(false);
  expect(q.get("winter")).toBe("1");
  expect(q.get("lang")).toBe("en");
  const back = fromQuery(`?${q}`, base);
  expect(back).toMatchObject({
    mode: "walk",
    season: "winter",
    language: "en",
    date: base.date,
    time: base.time,
  });
  expect(back.end?.lon).toBe(park.lon);
});

test("the phone's own position (the real walk, #65) never goes into the link", () => {
  const base = initialState("2026-10-29");
  const here = { label: "Mein Standort", lon: 9.2201, lat: 49.1413, gps: true };
  const to = { label: "Rathaus", lon: 9.2195, lat: 49.1421 };
  const q = new URLSearchParams(toQuery({ ...base, start: here, end: to }));
  expect(q.has("from")).toBe(false);
  expect(q.has("fromName")).toBe(false);
  expect(q.get("to")).toBe("9.2195,49.1421");
});
