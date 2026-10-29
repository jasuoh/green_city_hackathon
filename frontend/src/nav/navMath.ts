// Walking along a route: where on it a position is, what lies ahead, and a simulated walk
// (as the prototype's navigation, prototype/index.html). Positions come from a PositionSource, so
// the panel, the camera and this maths do not care whether they are simulated or from GPS (#65).
import type {
  Language,
  LonLat,
  Maneuver,
  RouteResponse,
  RouteVariant,
} from "../api/types";
import { formatDistance, formatShare } from "../format";
import { t as text } from "../i18n";
import { kindOf, type ShadeKind } from "../planner/shadeSegments";
import { clockText } from "../planner/timeSlots";

// Metres per degree near Heilbronn (49.14° N); plenty for a city
export const M_PER_DEG_LAT = 111_195;
export const M_PER_DEG_LON = M_PER_DEG_LAT * Math.cos((49.14 * Math.PI) / 180);

export const OFF_ROUTE = 40; // m: further away counts as off the route
export const ARRIVED = 15; // m left: the destination is reached
export const SIM_SECONDS = 60; // the simulation walks the whole route in about a minute
const LOOK_BACK = 30; // m: a new position is first searched from a bit before the last one

export type Track = {
  coords: LonLat[];
  cum: number[]; // m from the start to each point
  total: number;
  shadeEnds: { toM: number; shade: number }[]; // per edge: where it ends, its shade
};

const xy = ([lon, lat]: LonLat): [number, number] => [
  lon * M_PER_DEG_LON,
  lat * M_PER_DEG_LAT,
];

/** Metres from the first point to each point. */
export function cumulativeLength(coords: LonLat[]): number[] {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) {
    const [a, b] = [xy(coords[i - 1]), xy(coords[i])];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return cum;
}

/** The route as one line; an edge's first point is dropped when it repeats the last one. */
export function buildTrack(variant: RouteVariant): Track {
  const coords: LonLat[] = [];
  const shadeEnds: Track["shadeEnds"] = [];
  for (const f of variant.geojson.features) {
    for (const c of f.geometry.coordinates as LonLat[]) {
      const last = coords[coords.length - 1];
      if (!last || last[0] !== c[0] || last[1] !== c[1]) coords.push(c);
    }
    shadeEnds.push({ toM: 0, shade: f.properties.shade });
  }
  const cum = cumulativeLength(coords);
  // where each edge ends along the track
  let at = 0;
  variant.geojson.features.forEach((f, k) => {
    const c = cumulativeLength(f.geometry.coordinates as LonLat[]);
    at += c[c.length - 1];
    shadeEnds[k].toM = at;
  });
  return { coords, cum, total: cum[cum.length - 1] ?? 0, shadeEnds };
}

/** The point `s` metres along the track (clamped to its ends). */
export function pointAt(t: Track, s: number): LonLat {
  if (s <= 0) return t.coords[0];
  if (s >= t.total) return t.coords[t.coords.length - 1];
  const i = Math.max(
    1,
    t.cum.findIndex((c) => c >= s),
  );
  const [a, b] = [t.coords[i - 1], t.coords[i]];
  const k = (s - t.cum[i - 1]) / (t.cum[i] - t.cum[i - 1] || 1);
  return [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])];
}

export type Located = { s: number; d: number; i: number }; // along, off (m), segment end index

/** The nearest point of the track to `p`, only on segments ending after `from` metres. */
export function nearest(t: Track, p: LonLat, from: number): Located {
  const q = xy(p);
  let best: Located = { s: 0, d: Infinity, i: 1 };
  for (let i = 1; i < t.coords.length; i++) {
    if (t.cum[i] < from) continue;
    const [a, b] = [xy(t.coords[i - 1]), xy(t.coords[i])];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const k = Math.max(
      0,
      Math.min(
        1,
        ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
    const d = Math.hypot(a[0] + k * dx - q[0], a[1] + k * dy - q[1]);
    if (d < best.d)
      best = { s: t.cum[i - 1] + k * (t.cum[i] - t.cum[i - 1]), d, i };
  }
  return best;
}

/**
 * Where `p` is on the track, `lastS` metres along it before: first searched from a bit before
 * there, so a nearby part already walked (or a parallel later one) does not win; the whole track
 * only when that is far off.
 */
export function locate(t: Track, p: LonLat, lastS: number): Located {
  const ahead = nearest(t, p, lastS - LOOK_BACK);
  return ahead.d <= OFF_ROUTE ? ahead : nearest(t, p, -Infinity);
}

/** Direction of travel at `s` metres, in degrees clockwise from north (a map bearing). */
export function headingAt(t: Track, s: number): number {
  const k = t.cum.findIndex((c) => c > s);
  // at or past the end: the last segment
  const i = k === -1 ? t.coords.length - 1 : Math.max(1, k);
  const [a, b] = [xy(t.coords[i - 1]), xy(t.coords[i])];
  return (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
}

/** Shade, half shade or sun at `s` metres (the shade strip's limits). */
export function shadeAt(t: Track, s: number): ShadeKind {
  const edge = t.shadeEnds.find((e) => e.toM >= s) ?? t.shadeEnds.at(-1);
  return kindOf(edge?.shade ?? 0);
}

export type Turn = { inM: number; instruction: string };

/**
 * The next maneuver more than 5 m ahead of `s`. Valhalla's lengths differ a little from ours, so
 * they are scaled to the track's length `total`.
 */
export function nextTurn(
  maneuvers: Maneuver[],
  total: number,
  s: number,
): Turn | null {
  const sum = maneuvers.reduce((a, m) => a + m.length_m, 0);
  if (!sum) return null;
  const scale = total / sum;
  let at = 0;
  for (const m of maneuvers) {
    if (at * scale > s + 5)
      return { inM: at * scale - s, instruction: m.instruction };
    at += m.length_m;
  }
  return null;
}

/** Distance to go: in 10 m steps under a km ("120 m"), else km with one decimal ("1,2 km"). */
export function distanceText(m: number, lang: Language): string {
  return formatDistance(m < 1000 ? Math.round(m / 10) * 10 : m, lang);
}

/** "In 120 m: Links abbiegen …"; empty without a turn. */
export function turnText(turn: Turn | null, lang: Language): string {
  if (!turn) return "";
  return text(lang, "navTurn")
    .replace("{dist}", distanceText(turn.inM, lang))
    .replace("{instruction}", turn.instruction);
}

/**
 * The line under the navigation: by day the route's shade share (sun share in winter) and the
 * shadows' time; at night (sun below the horizon) only that it is night, as the route card does.
 */
export function sunSummary(
  route: RouteResponse,
  lang: Language,
): { night: boolean; line: string } {
  const time = clockText(route.time.slice(11, 16), lang);
  if (route.sun.elevation < 0)
    return {
      night: true,
      line: text(lang, "navNightAt").replace("{time}", time),
    };
  const winter = route.season === "winter";
  const share = text(lang, winter ? "navShareSun" : "navShareShade").replace(
    "{share}",
    formatShare(
      winter ? 1 - route.cool_safe.shade : route.cool_safe.shade,
      lang,
    ),
  );
  return {
    night: false,
    line: `${share} · ${text(lang, "navShadowsFor").replace("{time}", time)}`,
  };
}

/** What the pill says: off the route wins, then night (no shade to follow), else shade here. */
export function pillKind(
  offRoute: number | null,
  night: boolean,
  kind: ShadeKind,
): "off" | "night" | ShadeKind {
  if (offRoute !== null) return "off";
  return night ? "night" : kind;
}

/** Gives positions along a track until the returned function is called. */
export type PositionSource = (
  track: Track,
  emit: (p: LonLat) => void,
) => () => void;

/** A time-lapse walk: the start at once, then one step a second, SIM_SECONDS for the route. */
export const simulation: PositionSource = (track, emit) => {
  const step = track.total / SIM_SECONDS;
  let s = 0;
  emit(pointAt(track, 0));
  const timer = setInterval(() => {
    s = Math.min(s + step, track.total);
    emit(pointAt(track, s));
  }, 1000);
  return () => clearInterval(timer);
};
