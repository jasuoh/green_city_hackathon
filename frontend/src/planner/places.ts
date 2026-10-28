// Small pure helpers of the planner.
import type { Language, NamedPlace, Place } from "../api/types";
import type { AppState } from "../app/state";
import { t } from "../i18n";

/** A map click sets the start, then the destination, then starts over (as in the prototype). */
export function clickTarget(state: AppState): "setStart" | "setEnd" {
  return state.start && !state.end ? "setEnd" : "setStart";
}

/** Nominatim labels are long ("Name, number, street, district, city, …"): keep the first two parts. */
export function shortLabel(label: string): string {
  return label.split(",").slice(0, 2).join(",").trim();
}

/** The name to show; a map point (empty label) gets the text of the current language. */
export function placeText(place: Place | null, lang: Language): string {
  if (!place) return "";
  return place.label || t(lang, "mapPoint");
}

/** Nominatim can return several objects with the same name (station node and building). */
export function uniqueByLabel<T extends { label: string }>(hits: T[]): T[] {
  const seen = new Set<string>();
  return hits.filter((h) => !seen.has(h.label) && seen.add(h.label));
}

/** Places grouped by category, categories and places in their first order. */
export function byCategory(places: NamedPlace[]): [string, NamedPlace[]][] {
  const groups = new Map<string, NamedPlace[]>();
  for (const p of places)
    groups.set(p.category, [...(groups.get(p.category) ?? []), p]);
  return [...groups];
}

/** Map labels of the important places from zoom 14, names in the chosen language. */
export function labelledPlaces(
  places: NamedPlace[],
  lang: Language,
  zoom: number,
): { id: string; text: string; lon: number; lat: number }[] {
  if (zoom < 14) return [];
  return places.map((p) => ({
    id: p.id,
    text: p.name[lang],
    lon: p.lon,
    lat: p.lat,
  }));
}
