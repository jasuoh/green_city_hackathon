// The words for rain on the route: the line on the route card and the departure chips.
import type { Language } from "../api/types";
import { t } from "../i18n";
import { distanceText } from "../nav/navMath";
import { timeSlots } from "../planner/timeSlots";
import type { Weather } from "../planner/weatherText";
import { bestDeparture, type Departure, type RouteRain } from "./rainMath";

/** "Regen in 15 min ab 1,2 km", "Regen schon am Start" or "Trocken bis zum Ziel". */
export function rainLine(rain: RouteRain, lang: Language): string {
  if (rain.wetAtM === null || rain.wetInMin === null)
    return t(lang, rain.covered ? "rainDry" : "rainDryInWindow");
  if (rain.wetInMin === 0 || rain.wetAtM < 10) return t(lang, "rainAtStart");
  return t(lang, "rainFrom")
    .replace("{min}", String(rain.wetInMin))
    .replace("{dist}", distanceText(rain.wetAtM, lang));
}

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  hourCycle: "h23",
  hour: "2-digit",
  minute: "2-digit",
});

/** "HH:MM" in Heilbronn of the moment `ms` (epoch ms). */
export function berlinClock(ms: number): string {
  return clock.format(ms);
}

const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });

/** "YYYY-MM-DD" in Heilbronn of the moment `ms`. */
export function berlinDate(ms: number): string {
  return day.format(ms);
}

export type Chip = { time: string; dry: boolean; best: boolean };

/** The departures the slider can be set to, as Heilbronn clock times, the best one marked. */
export function slotChips(slots: Departure[]): Chip[] {
  const offered = new Set(timeSlots());
  const usable = slots.filter((d) => offered.has(berlinClock(d.time)));
  const best = bestDeparture(usable);
  return usable.map((d) => ({
    time: berlinClock(d.time),
    dry: d.rain.wetMinutes === 0,
    best: d === best,
  }));
}

/**
 * The weather line's rain from the radar where it sees the time (it is finer than the hourly
 * forecast, and it carries the demo rain); `soon` is rainSoon() at the Marktplatz.
 */
export function withRadar(
  w: Weather,
  soon: { now: boolean; from: number | null } | null,
  radarEnd: string, // "HH:MM" in Heilbronn where the radar's last frame ends
): Weather {
  if (!soon) return w;
  if (soon.now) return { ...w, precipitation_mm: 1, rain_from: null };
  // dry now; rain later: the radar's start, else the hourly forecast's beyond the radar's sight
  const hourly =
    w.rain_from !== null && w.rain_from >= radarEnd ? w.rain_from : null;
  return {
    ...w,
    precipitation_mm: 0,
    precipitation_probability: null,
    rain_from: soon.from === null ? hourly : berlinClock(soon.from),
  };
}

/** The navigation's rain note: "Hier regnet es" or "Regen in 3 min, nach 600 m". */
export function navRainText(
  ahead: { inM: number; inMin: number },
  lang: Language,
): string {
  if (ahead.inM < 10) return t(lang, "navRainHere");
  return t(lang, "navRainAhead")
    .replace("{min}", String(Math.max(1, ahead.inMin)))
    .replace("{dist}", distanceText(ahead.inM, lang));
}
