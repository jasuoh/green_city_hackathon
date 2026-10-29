// Felt temperature along the route (#85): what the shade (or winter sun) difference means for the body.
//
// Model, source and assumptions:
// - Source: German Weather Service (DWD) Klima-Michel-Modell / VDI 3787 Part 2 (Jendritzky et al.
//   1990) and urban UTCI/PET shade studies (Matzarakis et al. 1999; Lee et al. 2016). Direct solar
//   radiation raises mean radiant temperature (T_mrt) by ~25–35 K over shade, which corresponds to
//   a perceived temperature (PET / UTCI) increase of up to ΔT_max = 8 °C in full sunshine (~4–8 °C
//   in direct summer sun at mid-to-high solar elevation, 0 °C in shade or at night).
// - Formula:
//     ΔT_sun = ΔT_max × (sunshine_min / 60) × sqrt(sin(sun_elevation))
//   for sun_elevation > 0, sunshine_min >= 15 min/h and cloud_cover < 80 % (otherwise 0 °C).
//   The sqrt(sin(elevation)) factor accounts for atmospheric attenuation at low sun angles combined
//   with the vertical cylindrical projection of a walking or cycling human body.
// - Route felt temperature (time-weighted over sun and shade segments; variant.shade is the
//   time/length-weighted shade share in 0..1, so 1 - variant.shade is the sun share):
//     T_route(v) = T_air + (1 - v.shade) × ΔT_sun
// - Route difference:
//     ΔT = T_route(fastest) - T_route(cool_safe)   in summer (cool route is cooler)
//     ΔT = T_route(cool_safe) - T_route(fastest)   in winter (sunny route is warmer)
//   Shown only when ΔT >= 1 °C, rounded to whole degrees (no fake precision, never "0 °C").
import { useEffect, useState } from "react";
import { fetchWeather } from "../api/client";
import type {
  Language,
  RouteResponse,
  RouteVariant,
  WeatherDay,
  WeatherHour,
} from "../api/types";
import { t } from "../i18n";

export type HeatWeather = Pick<
  WeatherHour,
  "temperature_c" | "sunshine_min" | "cloud_cover"
>;

const MAX_SUN_SURPLUS_C = 8;
const MIN_SUNSHINE_MIN = 15;
const OVERCAST_CLOUD_PCT = 80;

/** Radiation surplus in direct sun (0..8 °C); 0 at night or under overcast skies. */
export function sunSurplusC(
  sunElevation: number,
  sunshineMin: number | null,
  cloudCover: number | null = null,
): number {
  if (sunElevation <= 0) return 0;
  if (cloudCover !== null && cloudCover >= OVERCAST_CLOUD_PCT) return 0;
  const sunMin =
    sunshineMin !== null
      ? sunshineMin
      : cloudCover !== null
        ? (1 - cloudCover / 100) * 60
        : 0;
  if (sunMin < MIN_SUNSHINE_MIN) return 0;
  const sunshineShare = Math.min(1, Math.max(0, sunMin / 60));
  const rad = (Math.min(90, sunElevation) * Math.PI) / 180;
  return MAX_SUN_SURPLUS_C * sunshineShare * Math.sqrt(Math.sin(rad));
}

/** Time-weighted felt temperature (°C) along a route variant. */
export function routeFeltC(
  variant: Pick<RouteVariant, "shade">,
  airTempC: number,
  sunElevation: number,
  sunshineMin: number | null,
  cloudCover: number | null = null,
): number {
  const sunShare = Math.min(1, Math.max(0, 1 - variant.shade));
  return (
    airTempC + sunShare * sunSurplusC(sunElevation, sunshineMin, cloudCover)
  );
}

/** Whole-degree felt temperature advantage of the cool/sunny route, or null when < 1 °C. */
export function heatDiffC(
  route: RouteResponse,
  hour: HeatWeather | null,
): number | null {
  if (route.rain || route.sun.elevation <= 0 || !hour) return null;
  if (hour.temperature_c === null) return null;
  const surplus = sunSurplusC(
    route.sun.elevation,
    hour.sunshine_min,
    hour.cloud_cover,
  );
  if (surplus <= 0) return null;
  const fastFelt = routeFeltC(
    route.fastest,
    hour.temperature_c,
    route.sun.elevation,
    hour.sunshine_min,
    hour.cloud_cover,
  );
  const coolFelt = routeFeltC(
    route.cool_safe,
    hour.temperature_c,
    route.sun.elevation,
    hour.sunshine_min,
    hour.cloud_cover,
  );
  const diff =
    route.season === "winter" ? coolFelt - fastFelt : fastFelt - coolFelt;
  if (diff < 1) return null;
  return Math.round(diff);
}

/** Localized felt-heat line for the route card, or null when not meaningful. */
export function heatText(
  route: RouteResponse,
  hour: HeatWeather | null,
  lang: Language,
): string | null {
  const deg = heatDiffC(route, hour);
  if (deg === null) return null;
  const key = route.season === "winter" ? "heatWarmer" : "heatCooler";
  return t(lang, key).replace("{deg}", String(deg));
}

/** The WeatherHour matching `routeTime` ("YYYY-MM-DDTHH:MM" or "HH:MM"), or null. */
export function heatHourAt(
  day: WeatherDay | null,
  routeTime: string,
): WeatherHour | null {
  if (!day) return null;
  const [datePart, timePart] = routeTime.includes("T")
    ? routeTime.split("T")
    : [day.date, routeTime];
  if (day.date !== datePart || !timePart) return null;
  const hh = `${timePart.slice(0, 2)}:00`;
  return day.hours.find((h) => h.time === hh) ?? null;
}

/** Loads the WeatherHour for `routeTime` ("YYYY-MM-DDTHH:MM"); null when unavailable. */
export function useWeatherHour(routeTime: string): WeatherHour | null {
  const date = routeTime.slice(0, 10);
  const [day, setDay] = useState<WeatherDay | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchWeather(date, controller.signal).then(setDay, () => {});
    return () => controller.abort();
  }, [date]);

  return heatHourAt(day, routeTime);
}
