import { expect, test } from "vitest";
import type { RouteResponse, RouteVariant } from "../api/types";
import { en } from "../i18n/en";
import { cardModel, splitKeyNumber } from "./routeCardModel";

const variant = (
  length_m: number,
  time_s: number,
  shade: number,
  danger: number | null = 0.47,
): RouteVariant => ({
  geojson: { type: "FeatureCollection", features: [] },
  length_m,
  time_s,
  shade,
  danger,
  measured_share: danger === null ? null : 0.49,
});

const route = (over: Partial<RouteResponse> = {}): RouteResponse => ({
  time: "2026-07-15T15:00",
  mode: "walk",
  season: "summer",
  sun: { elevation: 57, azimuth: 221 },
  fastest: variant(2800, 2016, 0.32, null),
  cool_safe: variant(2940, 2118, 0.56, null),
  ...over,
});

test("finding: extra minutes (as the table rounds them) for more shade", () => {
  expect(cardModel(route(), "de").finding).toBe(
    "+1 min für 24 Prozentpunkte mehr Schatten",
  );
  expect(cardModel(route(), "en").finding).toBe(
    "+1 min for 24 points more shade",
  );
});

test("rows for both routes; danger is a dash on foot", () => {
  const m = cardModel(route(), "de");
  expect(m.rows).toEqual([
    {
      key: "fastest",
      label: "Schnellste",
      distance: "2,8 km",
      duration: "34 min",
      shade: "32 %",
      danger: "–",
    },
    {
      key: "cool_safe",
      label: "Kühl & sicher",
      distance: "2,9 km",
      duration: "35 min",
      shade: "56 %",
      danger: "–",
    },
  ]);
  const bike = cardModel(
    route({
      mode: "bike",
      fastest: variant(3070, 774, 0.4, 0.488),
      cool_safe: variant(2983, 816, 0.46, 0.462),
    }),
    "en",
  );
  expect(bike.rows.map((r) => r.danger)).toEqual(["0.49", "0.46"]);
});

test("a faster cool route says so", () => {
  const m = cardModel(
    route({
      fastest: variant(3070, 774, 0.4),
      cool_safe: variant(2983, 714, 0.46),
    }),
    "de",
  );
  expect(m.finding).toBe("1 min schneller und 6 Prozentpunkte mehr Schatten");
});

test("same time: no plus-zero minutes", () => {
  const same = route({
    fastest: variant(3400, 840, 0.64),
    cool_safe: variant(3300, 830, 0.69),
  });
  expect(cardModel(same, "de").finding).toBe(
    "Gleich schnell und 5 Prozentpunkte mehr Schatten",
  );
  expect(cardModel(same, "en").finding).toBe(
    "Just as fast and 5 points more shade",
  );
});

test("no gain: the fastest route is already the shadiest", () => {
  const m = cardModel(
    route({
      fastest: variant(2800, 2016, 0.5),
      cool_safe: variant(2800, 2016, 0.5),
    }),
    "en",
  );
  expect(m.finding).toBe("The fastest route is already the shadiest");
});

test("winter looks for sun", () => {
  const m = cardModel(
    route({
      season: "winter",
      fastest: variant(2800, 2016, 0.6),
      cool_safe: variant(2900, 2076, 0.35),
    }),
    "de",
  );
  expect(m.finding).toBe("+1 min für 25 Prozentpunkte mehr Sonne");
});

test("test_night_message: below the horizon everything is in shade", () => {
  const m = cardModel(route({ sun: { elevation: -5, azimuth: 300 } }), "de");
  expect(m.finding).toBe("Nachts liegt alles im Schatten");
  expect(
    cardModel(route({ sun: { elevation: -5, azimuth: 300 } }), "en").finding,
  ).toBe("At night everything is in shade");
});

test("minutes match the table: both 11 min is just as fast", () => {
  const m = cardModel(
    route({
      fastest: variant(900, 630, 0.3),
      cool_safe: variant(920, 660, 0.5),
    }),
    "en",
  );
  expect(m.finding).toBe("Just as fast and 20 points more shade");
});

test("faster in English", () => {
  const m = cardModel(
    route({
      fastest: variant(3070, 774, 0.4),
      cool_safe: variant(2983, 714, 0.46),
    }),
    "en",
  );
  expect(m.finding).toBe("1 min faster and 6 points more shade");
});

test("winter without gain: the fastest route is already the sunniest", () => {
  const m = cardModel(
    route({
      season: "winter",
      fastest: variant(2800, 2016, 0.3),
      cool_safe: variant(2800, 2016, 0.3),
    }),
    "en",
  );
  expect(m.finding).toBe(en.findingNoneSun);
});

test("a gain that vanishes after rounding is no gain", () => {
  const m = cardModel(
    route({
      fastest: variant(2800, 2016, 0.321),
      cool_safe: variant(2800, 2016, 0.324),
    }),
    "en",
  );
  expect(m.finding).toBe("The fastest route is already the shadiest");
});

test("night wins over winter", () => {
  const m = cardModel(
    route({ season: "winter", sun: { elevation: -1, azimuth: 0 } }),
    "en",
  );
  expect(m.finding).toBe("At night everything is in shade");
});

test("one point is singular", () => {
  const one = route({
    fastest: variant(900, 630, 0.32),
    cool_safe: variant(920, 700, 0.33),
  });
  expect(cardModel(one, "en").finding).toBe("+1 min for 1 point more shade");
  expect(cardModel(one, "de").finding).toBe(
    "+1 min für 1 Prozentpunkt mehr Schatten",
  );
});

test("the key number: minutes with their unit, else the bare number", () => {
  expect(splitKeyNumber("+2 min for 24 points more shade")).toEqual([
    "",
    "+2 min",
    " for 24 points more shade",
  ]);
  expect(
    splitKeyNumber("1 min schneller und 6 Prozentpunkte mehr Schatten"),
  ).toEqual(["", "1 min", " schneller und 6 Prozentpunkte mehr Schatten"]);
  expect(splitKeyNumber("Just as fast and 5 points more shade")).toEqual([
    "Just as fast and ",
    "5",
    " points more shade",
  ]);
  expect(splitKeyNumber("At night everything is in shade")).toBeNull();
});

test("every finding with a number has its key number found", () => {
  for (const lang of ["de", "en"] as const) {
    for (const r of [
      route(),
      route({
        fastest: variant(3070, 774, 0.4),
        cool_safe: variant(2983, 714, 0.46),
      }),
      route({
        fastest: variant(900, 630, 0.3),
        cool_safe: variant(920, 660, 0.5),
      }),
      route({
        season: "winter",
        fastest: variant(2800, 2016, 0.6),
        cool_safe: variant(2900, 2076, 0.35),
      }),
    ]) {
      expect(splitKeyNumber(cardModel(r, lang).finding)).not.toBeNull();
    }
  }
});

test("in rain the cool route looks for cover, also at night", () => {
  const wet = route({
    rain: true,
    sun: { elevation: -5, azimuth: 300 },
    fastest: variant(3400, 840, 0.32),
    cool_safe: variant(3300, 830, 0.4),
  });
  expect(cardModel(wet, "de").finding).toBe(
    "Gleich schnell und 8 Prozentpunkte mehr Schutz vor Regen",
  );
  expect(cardModel(wet, "en").finding).toBe(
    "Just as fast and 8 points more cover from rain",
  );
});

test("cardModel includes the felt heat line when weather is sunny and difference >= 1 °C", () => {
  const sunny = { temperature_c: 30, sunshine_min: 55, cloud_cover: 10 };
  expect(cardModel(route(), "de", sunny).heat).toBe(
    "Kühle Route: gefühlt 2 °C kühler",
  );
  expect(cardModel(route(), "en", sunny).heat).toBe(
    "Cool route: feels 2 °C cooler",
  );
  expect(
    cardModel(route(), "de", {
      temperature_c: 20,
      sunshine_min: 5,
      cloud_cover: 90,
    }).heat,
  ).toBeNull();
  expect(cardModel(route(), "de").heat).toBeNull();
});
