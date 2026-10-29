// Rain on the route (#82): the radar's nowcast read at the place and the time the walk gets
// there, and the departures in the next two hours that keep you dry.
import type { LonLat, Radar } from "../api/types";
import { cumulativeLength, pointAt, type Track } from "../nav/navMath";

export const WET = 0.5; // mm/h: less is a drizzle you do not need an umbrella for
const FRAME_MS = 5 * 60_000;
const STEP_S = 15; // s of walking between two looks at the radar
export const SLOT_MS = 15 * 60_000; // departures every quarter of an hour

export type RouteRain = {
  wetAtM: number | null; // m from the start to the first wet point
  wetInMin: number | null; // minutes after the departure until then
  wetMinutes: number; // minutes of the walk in rain
  peak: number; // mm/h, the heaviest rain on the way
  covered: boolean; // the radar's window reaches the end of the walk
};

/**
 * Rain in mm/h at `p` in frame `frame`; 0 outside the grid. The grid is a near-rectangle, so the
 * row comes from the latitude between the top and bottom edges and the column from the longitude
 * between the left and right edges at that height.
 */
export function rainAt(
  radar: Radar,
  frame: number,
  [lon, lat]: LonLat,
): number {
  const [tl, tr, br, bl] = radar.corners;
  const top = (tl[1] + tr[1]) / 2;
  const bottom = (bl[1] + br[1]) / 2;
  const v = (top - lat) / (top - bottom);
  const west = tl[0] + v * (bl[0] - tl[0]);
  const east = tr[0] + v * (br[0] - tr[0]);
  const u = (lon - west) / (east - west);
  if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) return 0;
  return (
    radar.frames[frame]?.mm_h[Math.floor(v * radar.rows)]?.[
      Math.floor(u * radar.cols)
    ] ?? 0
  );
}

/** The frame covering the moment `ms` (epoch ms); -1 outside the radar's window. */
export function frameIndex(radar: Radar, ms: number): number {
  if (!radar.frames.length) return -1;
  const f = Math.floor((ms - Date.parse(radar.frames[0].time)) / FRAME_MS);
  return f >= 0 && f < radar.frames.length ? f : -1;
}

/** The walk of `durationSec` along `track`, leaving at `departure` (epoch ms), against the radar. */
export function routeRain(
  radar: Radar,
  track: Track,
  durationSec: number,
  departure: number,
): RouteRain {
  const out: RouteRain = {
    wetAtM: null,
    wetInMin: null,
    wetMinutes: 0,
    peak: 0,
    covered: true,
  };
  let wetS = 0;
  for (let t = 0; t < durationSec; t += STEP_S) {
    const f = frameIndex(radar, departure + t * 1000);
    if (f < 0) {
      out.covered = false;
      continue;
    }
    const s = (track.total * t) / durationSec;
    const mm = rainAt(radar, f, pointAt(track, s));
    out.peak = Math.max(out.peak, mm);
    if (mm < WET) continue;
    wetS += Math.min(STEP_S, durationSec - t);
    if (out.wetAtM === null) {
      out.wetAtM = Math.round(s);
      out.wetInMin = Math.round(t / 60);
    }
  }
  out.wetMinutes = Math.round(wetS / 60);
  return out;
}

export type Departure = { time: number; rain: RouteRain };

/** Leaving at `from` and then every full quarter of an hour, as long as the radar sees the whole walk. */
export function departures(
  radar: Radar,
  track: Track,
  durationSec: number,
  from: number,
): Departure[] {
  const out: Departure[] = [];
  for (
    let time = from;
    frameIndex(radar, time) >= 0;
    time = (Math.floor(time / SLOT_MS) + 1) * SLOT_MS
  ) {
    const rain = routeRain(radar, track, durationSec, time);
    if (!rain.covered) break;
    out.push({ time, rain });
  }
  return out;
}

/** The earliest dry departure, else the one with the fewest wet minutes and the lightest rain. */
export function bestDeparture(slots: Departure[]): Departure | null {
  let best: Departure | null = null;
  for (const d of slots) {
    if (
      !best ||
      d.rain.wetMinutes < best.rain.wetMinutes ||
      (d.rain.wetMinutes === best.rain.wetMinutes &&
        d.rain.peak < best.rain.peak)
    )
      best = d;
  }
  return best;
}

/** Rain at `p` at the moment `ms`, or the moment it starts later in the radar's window; null outside it. */
export function rainSoon(
  radar: Radar,
  ms: number,
  p: LonLat,
): { now: boolean; from: number | null } | null {
  const f = frameIndex(radar, ms);
  if (f < 0) return null;
  if (rainAt(radar, f, p) >= WET) return { now: true, from: null };
  for (let k = f + 1; k < radar.frames.length; k++)
    if (rainAt(radar, k, p) >= WET)
      return { now: false, from: Date.parse(radar.frames[k].time) };
  return { now: false, from: null };
}

// m/s of the straight line between start and destination, streets' detours included
const LINE_SPEED = { walk: 1.0, bike: 3.5 };

/**
 * Rain on the way from `from` to `to` leaving at `ms`, read as the route card does, on the
 * straight line between them at the time you would get there (the route is not known yet).
 */
export function rainOnTheWay(
  radar: Radar,
  ms: number,
  from: LonLat,
  to: LonLat,
  mode: "walk" | "bike",
): boolean {
  if (frameIndex(radar, ms) < 0) return false;
  const coords = [from, to];
  const cum = cumulativeLength(coords);
  const total = cum[1];
  const line: Track = { coords, cum, total, shadeEnds: [] };
  const seconds = Math.max(60, total / LINE_SPEED[mode]);
  return routeRain(radar, line, seconds, ms).wetAtM !== null;
}
