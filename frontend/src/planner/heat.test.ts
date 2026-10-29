import { expect, test } from "vitest";
import type {
  RouteResponse,
  RouteVariant,
  WeatherDay,
  WeatherHour,
} from "../api/types";
import {
  heatDiffC,
  heatHourAt,
  heatText,
  routeFeltC,
  sunSurplusC,
} from "./heat";

const variant = (shade: number): RouteVariant => ({
  geojson: { type: "FeatureCollection", features: [] },
  length_m: 2800,
  time_s: 2000,
  shade,
  danger: null,
  measured_share: null,
});

const route = (over: Partial<RouteResponse> = {}): RouteResponse => ({
  time: "2026-07-10T15:00",
  mode: "walk",
  season: "summer",
  sun: { elevation: 57, azimuth: 221 },
  fastest: variant(0.32),
  cool_safe: variant(0.56),
  ...over,
});

const hour = (over: Partial<WeatherHour> = {}): WeatherHour => ({
  time: "15:00",
  timestamp: "2026-07-10T15:00:00+02:00",
  temperature_c: 30,
  cloud_cover: 10,
  precipitation_mm: 0,
  precipitation_probability: 0,
  sunshine_min: 55,
  wind_speed_kmh: 10,
  wind_direction: 180,
  condition: "dry",
  icon: "clear-day",
  observed: false,
  ...over,
});

test("sunSurplusC: +4..+8 °C in direct summer sun, 0 at night or overcast", () => {
  const summer = sunSurplusC(60, 60, 0);
  expect(summer).toBeGreaterThanOrEqual(4);
  expect(summer).toBeLessThanOrEqual(8);

  // night: sun below horizon -> 0
  expect(sunSurplusC(-5, 60, 0)).toBe(0);
  expect(sunSurplusC(0, 60, 0)).toBe(0);

  // overcast: cloud cover >= 80 or sunshine < 15 min -> 0
  expect(sunSurplusC(57, 5, 90)).toBe(0);
  expect(sunSurplusC(57, 10, 40)).toBe(0);
  expect(sunSurplusC(57, 30, 85)).toBe(0);
});

test("routeFeltC weights the radiation surplus by the sun share of the route", () => {
  // full shade (shade = 1) -> air temperature
  expect(routeFeltC({ shade: 1 }, 28, 60, 60, 0)).toBe(28);
  // full sun (shade = 0) -> air temperature + full sun surplus
  const surplus = sunSurplusC(60, 60, 0);
  expect(routeFeltC({ shade: 0 }, 28, 60, 60, 0)).toBeCloseTo(28 + surplus, 5);
  // half shade (shade = 0.5) -> halfway between shade and full sun
  expect(routeFeltC({ shade: 0.5 }, 28, 60, 60, 0)).toBeCloseTo(
    28 + 0.5 * surplus,
    5,
  );
});

test("summer midday/afternoon: positive difference and localized cooler line", () => {
  // fastest: 32 % shade (68 % sun), cool_safe: 56 % shade (44 % sun) -> 24 pp more shade
  expect(heatDiffC(route(), hour())).toBe(2);
  expect(heatText(route(), hour(), "de")).toBe(
    "Kühle Route: gefühlt 2 °C kühler",
  );
  expect(heatText(route(), hour(), "en")).toBe("Cool route: feels 2 °C cooler");
});

test("night -> none", () => {
  const nightRoute = route({ sun: { elevation: -3, azimuth: 300 } });
  expect(heatDiffC(nightRoute, hour())).toBeNull();
  expect(heatText(nightRoute, hour(), "de")).toBeNull();
});

test("overcast -> none", () => {
  expect(
    heatDiffC(route(), hour({ sunshine_min: 5, cloud_cover: 95 })),
  ).toBeNull();
  expect(
    heatText(route(), hour({ sunshine_min: 5, cloud_cover: 95 }), "en"),
  ).toBeNull();
});

test("difference below 1 °C -> none (never '0 °C')", () => {
  const tinyGain = route({
    fastest: variant(0.5),
    cool_safe: variant(0.55),
  });
  expect(heatDiffC(tinyGain, hour())).toBeNull();
  expect(heatText(tinyGain, hour(), "de")).toBeNull();
});

test("winter -> wording flips to warmer when the route has more sun", () => {
  const winterSunny = route({
    season: "winter",
    sun: { elevation: 22, azimuth: 180 },
    fastest: variant(0.65),
    cool_safe: variant(0.35),
  });
  const winterHour = hour({
    temperature_c: 4,
    sunshine_min: 55,
    cloud_cover: 10,
  });
  expect(heatDiffC(winterSunny, winterHour)).toBeGreaterThanOrEqual(1);
  expect(heatText(winterSunny, winterHour, "de")).toBe(
    "Mehr Sonne: gefühlt 1 °C wärmer",
  );
  expect(heatText(winterSunny, winterHour, "en")).toBe(
    "More sun: feels 1 °C warmer",
  );
});

test("rain or missing weather -> none", () => {
  expect(heatDiffC(route({ rain: true }), hour())).toBeNull();
  expect(heatDiffC(route(), null)).toBeNull();
  expect(heatDiffC(route(), hour({ temperature_c: null }))).toBeNull();
});

test("heatHourAt picks the hour of route.time on the matching date", () => {
  const h15 = hour({ time: "15:00" });
  const day: WeatherDay = {
    date: "2026-07-10",
    source: "Bright Sky",
    attribution: "DWD",
    hours: [h15],
  };
  expect(heatHourAt(day, "2026-07-10T15:30")).toBe(h15);
  expect(heatHourAt(day, "2026-07-11T15:30")).toBeNull();
  expect(heatHourAt(null, "2026-07-10T15:30")).toBeNull();
});
