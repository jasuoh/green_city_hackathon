// The planned route in the URL (#83): a link opens exactly that route. Pure, so both directions
// are tested; App reads the query once at the start and writes it back on every change.
import type { Place } from "../api/types";
import { type DisplayPlace, placeText } from "../planner/places";
import { timeSlots } from "../planner/timeSlots";
import type { AppState } from "./state";

// Stadtkreis Heilbronn, as the address search (backend/app/geocode.py VIEWBOX)
const [W, S, E, N] = [9.08, 49.06, 9.33, 49.23];
const MAX_NAME = 200;

const coord = (x: number) => String(Math.round(x * 1e5) / 1e5);

/**
 * The query (without "?") for the start, destination and settings of `state`; empty before a
 * place is chosen (but for the rain demo), so a reloaded or bookmarked start page keeps today's
 * date and the browser's language.
 */
export function toQuery(state: AppState, rainDemo = false): string {
  // the made-up rain front (#82) stays with the link, so a reload or a shared link shows it too
  const demo = rainDemo ? "rain=demo" : "";
  if (!state.start && !state.end) return demo;
  const q = new URLSearchParams();
  const put = (key: "from" | "to", place: DisplayPlace | null) => {
    // the phone's own position stays on the phone (#65)
    if (!place || place.gps) return;
    q.set(key, `${coord(place.lon)},${coord(place.lat)}`);
    // a map point has no name; it opens as "Punkt auf der Karte" in either language
    if (place.label) q.set(`${key}Name`, placeText(place, state.language));
  };
  put("from", state.start);
  put("to", state.end);
  q.set("mode", state.mode);
  // the demo rain lies in the next two hours: a demo link opens now, not when it was made
  if (!rainDemo) {
    q.set("date", state.date);
    q.set("time", state.routeTime);
  }
  if (state.season === "winter") q.set("winter", "1");
  q.set("lang", state.language);
  if (rainDemo) q.set("rain", "demo");
  return q.toString();
}

function place(q: URLSearchParams, key: "from" | "to"): Place | null {
  const [lon, lat, ...rest] = (q.get(key) ?? "").split(",").map(Number);
  if (rest.length || !(lon >= W && lon <= E && lat >= S && lat <= N))
    return null;
  const label = (q.get(`${key}Name`) ?? "").trim().slice(0, MAX_NAME);
  return { label, lon, lat };
}

function isDate(s: string | null): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T12:00:00Z`);
  // 2026-02-30 rolls over to March; 2026-13-40 is no date at all
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

/** `base` with whatever `search` sets validly; anything missing or invalid keeps its default. */
export function fromQuery(search: string, base: AppState): AppState {
  const q = new URLSearchParams(search);
  const state = { ...base };
  const start = place(q, "from");
  const end = place(q, "to");
  if (start) state.start = start;
  if (end) state.end = end;
  const mode = q.get("mode");
  if (mode === "bike" || mode === "walk") state.mode = mode;
  // a demo link opens today at the demo's time (older demo links still carry date and time)
  const demo = q.get("rain") === "demo";
  const date = q.get("date");
  if (!demo && isDate(date)) state.date = date;
  const time = q.get("time");
  if (!demo && time && timeSlots().includes(time)) {
    state.time = time;
    state.routeTime = time;
  }
  if (q.get("winter") === "1") state.season = "winter";
  const lang = q.get("lang");
  if (lang === "de" || lang === "en") state.language = lang;
  return state;
}
