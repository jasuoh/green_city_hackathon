// Small pure helpers of the planner.
import type { Language, NamedPlace, Place } from "../api/types";
import type { Action, AppState } from "../app/state";
import { t } from "../i18n";

export type DisplayPlace = Place & {
  catalogueId?: string;
  catalogueNames?: NamedPlace["name"];
};

const SAME_SPOT_M = 20;

/** True when both places are set and closer than 20 m: no route to ask for. */
export function samePlace(a: Place | null, b: Place | null): boolean {
  if (!a || !b) return false;
  const m = 111_320; // metres per degree of latitude
  const dx = (a.lon - b.lon) * m * Math.cos((a.lat * Math.PI) / 180);
  const dy = (a.lat - b.lat) * m;
  return Math.hypot(dx, dy) < SAME_SPOT_M;
}

/** A map click sets the start, then the destination, then starts over (as in the prototype). */
export function clickTarget(state: AppState): "setStart" | "setEnd" {
  return state.start && !state.end ? "setEnd" : "setStart";
}

/** What a tap on the map or on a place name does: a new start also clears the old destination. */
export function pickActions(state: AppState, place: DisplayPlace): Action[] {
  const target = clickTarget(state);
  return target === "setStart" && state.end
    ? [
        { type: "setEnd", place: null },
        { type: "setStart", place },
      ]
    : [{ type: target, place }];
}

/** An important place as start or destination: its id and both names come along. */
export function catalogPlace(p: NamedPlace, lang: Language): DisplayPlace {
  return {
    label: p.name[lang],
    lon: p.lon,
    lat: p.lat,
    catalogueId: p.id,
    catalogueNames: p.name,
  };
}

/** Nominatim labels are long ("Name, number, street, district, city, …"): keep the first two parts. */
export function shortLabel(label: string): string {
  return label.split(",").slice(0, 2).join(",").trim();
}

/** The name to show; a map point (empty label) gets the text of the current language. */
export function placeText(place: DisplayPlace | null, lang: Language): string {
  if (!place) return "";
  const catalogueNames = place.catalogueNames;
  if (catalogueNames?.[lang]) return catalogueNames[lang];
  return place.label || t(lang, "mapPoint");
}

/** Nominatim can return several objects with the same name (station node and building). */
export function uniqueByLabel<T extends { label: string }>(hits: T[]): T[] {
  const seen = new Set<string>();
  return hits.filter((h) => !seen.has(h.label) && seen.add(h.label));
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

export type Box = { left: number; top: number; right: number; bottom: number };

/**
 * Which labels to hide so that no two shown ones overlap or come closer than `gap` px: in order,
 * a label is shown unless it hits one already shown (the catalogue's order is the priority).
 */
export function hiddenLabels(boxes: Box[], gap: number): boolean[] {
  const shown: Box[] = [];
  return boxes.map((b) => {
    const hits = shown.some(
      (s) =>
        b.left < s.right + gap &&
        s.left < b.right + gap &&
        b.top < s.bottom + gap &&
        s.top < b.bottom + gap,
    );
    if (!hits) shown.push(b);
    return hits;
  });
}

/**
 * Important places for the place field: all of them (up to `max`) while it is empty, else the
 * ones whose name in either language contains the text, those starting with it first.
 */
export function suggestPlaces(
  places: NamedPlace[],
  query: string,
  lang: Language,
  max = 6,
): NamedPlace[] {
  const q = query.trim().toLowerCase();
  if (!q) return places.slice(0, max);
  const names = (p: NamedPlace) =>
    [p.name[lang], ...Object.values(p.name)].map((n) => n.toLowerCase());
  const hits = places.filter((p) => names(p).some((n) => n.includes(q)));
  const starts = (p: NamedPlace) => names(p).some((n) => n.startsWith(q));
  return [...hits.filter(starts), ...hits.filter((p) => !starts(p))].slice(
    0,
    max,
  );
}
