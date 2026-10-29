// Rain ahead while walking (#82): from where you are on the route, the first rain you will
// meet at the time you get there.
import type { Radar } from "../api/types";
import { pointAt, type Track } from "../nav/navMath";
import { frameIndex, rainAt, WET } from "./rainMath";

const STEP_S = 15;

/**
 * The first wet point ahead of `s` metres on a walk of `durationSec` that left at `departure`
 * (epoch ms; the walk keeps the route's pace, so a time-lapse walk is read on the route's clock);
 * null when the rest of the way is dry as far as the radar sees.
 */
export function rainAhead(
  radar: Radar,
  track: Track,
  durationSec: number,
  departure: number,
  s: number,
): { inM: number; inMin: number } | null {
  if (!track.total) return null;
  const t0 = (durationSec * s) / track.total;
  for (let t = t0; t <= durationSec; t += STEP_S) {
    const f = frameIndex(radar, departure + t * 1000);
    if (f < 0) continue;
    const at = (track.total * t) / durationSec;
    if (rainAt(radar, f, pointAt(track, at)) >= WET)
      return { inM: Math.round(at - s), inMin: Math.round((t - t0) / 60) };
  }
  return null;
}
