// Numbers on screen, per language: "2,9 km" in German, "2.9 km" in English.
import type { Language } from "./api/types";

const oneDecimal = (lang: Language) =>
  new Intl.NumberFormat(lang, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

/** Under 1000 m in whole metres ("850 m"), else km with one decimal ("2,9 km"). */
export function formatDistance(m: number, lang: Language): string {
  const metres = Math.round(m);
  if (metres < 1000) return `${metres} m`;
  return `${oneDecimal(lang).format(m / 1000)} km`;
}

/** Whole minutes ("35 min"). */
export function formatDuration(s: number, _lang: Language): string {
  return `${Math.round(s / 60)} min`;
}

/** Share 0..1 in percent: "83 %" in German, "83%" in English. */
export function formatShare(x: number, lang: Language): string {
  const pct = Math.round(x * 100);
  return lang === "de" ? `${pct} %` : `${pct}%`;
}
