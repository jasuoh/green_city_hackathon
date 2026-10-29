// The weather line: one sentence on what the weather means for shade at the chosen time.
import type { Language, WeatherDay, WeatherHour } from "../api/types";
import { t } from "../i18n";
import { clockText, FORECAST_DAYS } from "./timeSlots";

/** The weather at the chosen time, with the start of rain coming soon (if any). */
export type Weather = {
  time: string;
  cloud_cover: number | null;
  precipitation_mm: number | null;
  precipitation_probability: number | null;
  /** "HH:MM" of the first rainy hour within RAIN_AHEAD_H, null if none or it rains already. */
  rain_from: string | null;
  source: string;
};

const RAIN_MM = 0.2;
const RAIN_PROBABILITY = 50;
const OVERCAST = 80;
/** A ride takes well under an hour; rain later in the day does not change the route. */
const RAIN_AHEAD_H = 3;

function rains(
  w: Pick<Weather, "precipitation_mm" | "precipitation_probability">,
) {
  return (
    (w.precipitation_mm ?? 0) >= RAIN_MM ||
    (w.precipitation_probability ?? 0) >= RAIN_PROBABILITY
  );
}

const hh = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** The weather of the hour `time` (HH:MM) falls in, or null when the day has no data for it.
 *
 * Bright Sky gives cloud cover at each timestamp, but rain and its probability for the hour
 * before it: the rain from 15:00 to 16:00 is in the "16:00" record.
 */
export function weatherAt(day: WeatherDay, time: string): Weather | null {
  const at = Number(time.slice(0, 2));
  // first match by "HH:MM": the slider stays within 06:00–21:00, away from the 02:00 that
  // repeats or is missing on the nights the clocks change
  const record = (hour: number): WeatherHour | undefined =>
    day.hours.find((h) => h.time === hh(hour));
  const now = record(at);
  if (!now) return null;
  const next = record(at + 1);
  const rain = {
    precipitation_mm: next?.precipitation_mm ?? null,
    precipitation_probability: next?.precipitation_probability ?? null,
  };
  let rainFrom: string | null = null;
  if (!rains(rain)) {
    // rain starting in one of the next RAIN_AHEAD_H hours (record one hour later)
    for (let start = at + 1; start <= at + RAIN_AHEAD_H; start++) {
      const r = record(start + 1);
      if (r && rains(r)) {
        rainFrom = hh(start);
        break;
      }
    }
  }
  return {
    time: now.time,
    cloud_cover: now.cloud_cover,
    ...rain,
    rain_from: rainFrom,
    source: day.source,
  };
}

/** The line's text; null when there is nothing to say (no cloud or rain data). */
export function weatherText(
  w: Weather,
  lang: Language,
  night = false,
): string | null {
  if (rains(w)) return t(lang, "weatherRain");
  if (w.rain_from) {
    return t(lang, "weatherRainFrom").replace(
      "{time}",
      clockText(w.rain_from, lang),
    );
  }
  if (w.cloud_cover === null) return null;
  if (w.cloud_cover >= OVERCAST) {
    return t(lang, night ? "weatherOvercastNight" : "weatherOvercast");
  }
  return t(lang, night ? "weatherClearNight" : "weatherSunny").replace(
    "{cloud}",
    String(Math.round(w.cloud_cover)),
  );
}

/**
 * What the line shows for `date`: its weather once loaded, a note when the service has no data
 * for it (404, remembered as `noData`), else nothing (still loading, or the service failed).
 */
export function weatherLineState(
  day: WeatherDay | null,
  noData: string | null,
  date: string,
): "weather" | "none" | "hidden" {
  if (day?.date === date) return "weather";
  return noData === date ? "none" : "hidden";
}

/** The note for a day without data: beyond the forecast it says how far that reaches. */
export function noWeatherText(date: string, today: string, lang: Language) {
  if (date <= today) return t(lang, "weatherNoneDay");
  return t(lang, "weatherNone").replace("{days}", String(FORECAST_DAYS));
}
