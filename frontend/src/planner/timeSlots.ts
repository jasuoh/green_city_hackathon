// The times the slider offers: 06:00 to 21:00 every 15 minutes, as local "HH:MM".
import type { Language } from "../api/types";

const FIRST = 6 * 60;
const LAST = 21 * 60;
const STEP = 15;

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

/** "06:00", "06:15", … "21:00" (61 slots). */
export function timeSlots(): string[] {
  const slots: string[] = [];
  for (let m = FIRST; m <= LAST; m += STEP) slots.push(hhmm(m));
  return slots;
}

/** Index of the slot nearest to `time`; times outside the day go to the first or last slot. */
export function slotIndex(time: string): number {
  const i = Math.round((minutes(time) - FIRST) / STEP);
  return Math.min(Math.max(i, 0), (LAST - FIRST) / STEP);
}

/** The slots 15 minutes before and after `time`, as far as they exist (for prefetching). */
export function neighbourSlots(time: string): string[] {
  const slots = timeSlots();
  const i = slotIndex(time);
  return [slots[i - 1], slots[i + 1]].filter((s) => s !== undefined);
}

/** "15:30 Uhr" in German, "3:30 pm" in English. */
export function clockText(time: string, lang: Language): string {
  if (lang === "de") return `${time} Uhr`;
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "am" : "pm"}`;
}

/** The date in the app's language ("Do., 29. Okt. 2026"); the native field follows the browser. */
export function dateText(date: string, lang: Language): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat(lang === "de" ? "de-DE" : "en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export const FORECAST_DAYS = 10; // the weather reaches this far (backend/app/weather.py)

/** The date picker's range: a year back (shade works for any day) to the end of the forecast. */
export function dateLimits(today: string): { min: string; max: string } {
  const [y, m, d] = today.split("-").map(Number);
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  return {
    min: iso(Date.UTC(y - 1, m - 1, d)),
    max: iso(Date.UTC(y, m - 1, d + FORECAST_DAYS)),
  };
}

/** Today in Heilbronn as YYYY-MM-DD. */
export const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(
    new Date(),
  );
