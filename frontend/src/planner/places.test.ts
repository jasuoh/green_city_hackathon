import { expect, test } from "vitest";
import type { NamedPlace } from "../api/types";
import { initialState } from "../app/state";
import {
  catalogPlace,
  clickTarget,
  hiddenLabels,
  labelledPlaces,
  pickActions,
  placeText,
  samePlace,
  shortLabel,
  suggestPlaces,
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

const named = (
  id: string,
  de: string,
  en: string,
  category = "city",
): NamedPlace => ({
  id,
  name: { de, en },
  category,
  lon: 9.2,
  lat: 49.1,
});
const PLACES = [
  named("hbf", "Hauptbahnhof", "Main station", "transport"),
  named("marktplatz", "Marktplatz", "Market square"),
  named("rathaus", "Rathaus", "Town hall"),
  named("pfuehlpark", "Pfühlpark", "Pfühlpark", "park"),
  named("wertwiesenpark", "Wertwiesenpark", "Wertwiesen Park", "park"),
];

test("suggestions: all important places (up to the limit) for an empty field", () => {
  expect(suggestPlaces(PLACES, "", "de").map((p) => p.id)).toEqual([
    "hbf",
    "marktplatz",
    "rathaus",
    "pfuehlpark",
    "wertwiesenpark",
  ]);
  expect(suggestPlaces(PLACES, " ", "de", 2)).toHaveLength(2);
});

test("suggestions match either language, ignore case, prefix matches first", () => {
  expect(suggestPlaces(PLACES, "park", "de").map((p) => p.id)).toEqual([
    "pfuehlpark",
    "wertwiesenpark",
  ]);
  expect(suggestPlaces(PLACES, "wert", "en").map((p) => p.id)).toEqual([
    "wertwiesenpark",
  ]);
  expect(suggestPlaces(PLACES, "town", "de").map((p) => p.id)).toEqual([
    "rathaus",
  ]);
  expect(suggestPlaces(PLACES, "MARKT", "de").map((p) => p.id)).toEqual([
    "marktplatz",
  ]);
  expect(suggestPlaces(PLACES, "Allee 12", "de")).toEqual([]);
});

test("selected catalogue places follow language even while the catalogue reloads", () => {
  const place = {
    label: "Rathaus",
    lon: 9.2,
    lat: 49.1,
    catalogueId: "rathaus",
    catalogueNames: { de: "Rathaus", en: "Town hall" },
  };
  expect(placeText(place, "en")).toBe("Town hall");
  expect(placeText(place, "de")).toBe("Rathaus");
});

test("external labels are never inferred to be catalogue selections", () => {
  const external = { label: "Rathaus", lon: 9.2, lat: 49.1 };
  expect(placeText(external, "en")).toBe("Rathaus");
  expect(placeText({ ...external, catalogueId: "missing" }, "en")).toBe(
    "Rathaus",
  );
});

test("samePlace: closer than 20 m counts as the same spot", () => {
  const hbf = { label: "Hauptbahnhof", lon: 9.2073, lat: 49.1425 };
  expect(samePlace(hbf, { ...hbf, label: "Punkt" })).toBe(true);
  expect(samePlace(hbf, { ...hbf, lon: 9.2074 })).toBe(true); // about 7 m east
  expect(samePlace(hbf, { ...hbf, lat: 49.1427 })).toBe(false); // about 22 m north
  expect(samePlace(hbf, null)).toBe(false);
});

test("a tap on the map or on a place name: start, then destination, then a new start", () => {
  const s = initialState("2026-07-15");
  const p = { label: "x", lon: 9.2, lat: 49.1 };
  const q = { label: "y", lon: 9.21, lat: 49.11 };
  expect(pickActions(s, p)).toEqual([{ type: "setStart", place: p }]);
  expect(pickActions({ ...s, start: p }, q)).toEqual([
    { type: "setEnd", place: q },
  ]);
  expect(pickActions({ ...s, start: p, end: q }, q)).toEqual([
    { type: "setEnd", place: null },
    { type: "setStart", place: q },
  ]);
});

test("an important place chosen keeps its id and both names", () => {
  const rathaus: NamedPlace = {
    id: "rathaus",
    name: { de: "Rathaus", en: "Town hall" },
    category: "city",
    lon: 9.2195,
    lat: 49.1421,
  };
  expect(catalogPlace(rathaus, "en")).toEqual({
    label: "Town hall",
    lon: 9.2195,
    lat: 49.1421,
    catalogueId: "rathaus",
    catalogueNames: { de: "Rathaus", en: "Town hall" },
  });
});

test("labels that would overlap a label before them are hidden, with a little air between", () => {
  const box = (left: number, top: number, width = 100, height = 20) => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
  });
  expect(
    hiddenLabels(
      [
        box(0, 0), // first: always shown
        box(50, 10), // on top of the first
        box(0, 22), // 2 px below the first: closer than the gap
        box(0, 40), // clear
        box(60, 45), // on top of a shown one (the fourth)
      ],
      4,
    ),
  ).toEqual([false, true, true, false, true]);
});

test("a hidden label does not hide the ones after it", () => {
  const boxes = [
    { left: 0, top: 0, right: 100, bottom: 20 },
    { left: 90, top: 0, right: 190, bottom: 20 }, // hidden by the first
    { left: 185, top: 0, right: 285, bottom: 20 }, // touches only the hidden one
  ];
  expect(hiddenLabels(boxes, 0)).toEqual([false, true, false]);
});
