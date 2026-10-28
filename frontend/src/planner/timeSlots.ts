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
