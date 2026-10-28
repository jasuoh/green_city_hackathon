import { expect, test } from "vitest";
import type { NamedPlace } from "../api/types";
import { initialState } from "../app/state";
import {
  byCategory,
  clickTarget,
  labelledPlaces,
  placeText,
  shortLabel,
  uniqueByLabel,
} from "./places";

test("a map click sets the start, then the destination, then starts over", () => {
  const s = initialState("2026-07-15");
  const p = { label: "x", lon: 9.2, lat: 49.1 };
  expect(clickTarget(s)).toBe("setStart");
  expect(clickTarget({ ...s, start: p })).toBe("setEnd");
  expect(clickTarget({ ...s, start: p, end: p })).toBe("setStart");
});

test("search hits are shortened to their first two parts", () => {
  expect(
    shortLabel(
      "Programmierschule 42, 8-10, Weipertstraße, Industriegebiet Neckar, Heilbronn, 74076, Deutschland",
    ),
  ).toBe("Programmierschule 42, 8-10");
  expect(shortLabel("Heilbronn")).toBe("Heilbronn");
});

test("quick choices are grouped by category in their first order", () => {
  const place = (id: string, category: string): NamedPlace => ({
    id,
    name: { de: id, en: id },
    category,
    lon: 9.2,
    lat: 49.1,
  });
  const groups = byCategory([
    place("hbf", "transport"),
    place("marktplatz", "city"),
    place("rathaus", "city"),
  ]);
  expect(groups.map(([c, ps]) => [c, ps.map((p) => p.id)])).toEqual([
    ["transport", ["hbf"]],
    ["city", ["marktplatz", "rathaus"]],
  ]);
});

test("a map point has no name of its own and shows the text of the current language", () => {
  const point = { label: "", lon: 9.2, lat: 49.1 };
  expect(placeText(point, "de")).toBe("Punkt auf der Karte");
  expect(placeText(point, "en")).toBe("Point on the map");
  expect(placeText({ ...point, label: "Pfühlpark" }, "en")).toBe("Pfühlpark");
  expect(placeText(null, "de")).toBe("");
});

test("search hits with the same name are shown once", () => {
  const hit = (label: string, lon: number) => ({ label, lon, lat: 49.14 });
  expect(
    uniqueByLabel([
      hit("Hauptbahnhof, Kernstadt", 1),
      hit("Hauptbahnhof, Kernstadt", 2),
      hit("Bahnhofstraße", 3),
    ]).map((h) => h.lon),
  ).toEqual([1, 3]);
});

test("place labels: the name in the chosen language, from zoom 14", () => {
  const hbf: NamedPlace = {
    id: "hbf",
    name: { de: "Hauptbahnhof", en: "Main station" },
    category: "transport",
    lon: 9.20726,
    lat: 49.14246,
  };
  expect(labelledPlaces([hbf], "en", 14)).toEqual([
    { id: "hbf", text: "Main station", lon: 9.20726, lat: 49.14246 },
  ]);
  expect(labelledPlaces([hbf], "de", 15)[0].text).toBe("Hauptbahnhof");
  expect(labelledPlaces([hbf], "de", 13.9)).toEqual([]);
});
