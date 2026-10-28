// The weather line: one sentence on what the weather means for shade at the chosen time.
import type { Language, WeatherDay, WeatherHour } from "../api/types";
import { t } from "../i18n";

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

/** The hour `time` (HH:MM) falls in, or null when the day has no data for it. */
export function weatherAt(day: WeatherDay, time: string): Weather | null {
  const hourOf = (h: WeatherHour) => Number(h.time.slice(0, 2));
  const at = Number(time.slice(0, 2));
  const i = day.hours.findIndex((h) => hourOf(h) === at);
  if (i < 0) return null;
  const h = day.hours[i];
  const soon = rains(h)
    ? undefined
    : day.hours
        .slice(i + 1)
        .find((n) => hourOf(n) <= at + RAIN_AHEAD_H && rains(n));
  return {
    time: h.time,
    cloud_cover: h.cloud_cover,
    precipitation_mm: h.precipitation_mm,
    precipitation_probability: h.precipitation_probability,
    rain_from: soon?.time ?? null,
    source: day.source,
  };
}

/** "18:00" in German, "6:00 PM" in English. */
function clock(time: string, lang: Language): string {
  if (lang === "de") return time;
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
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
      clock(w.rain_from, lang),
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
