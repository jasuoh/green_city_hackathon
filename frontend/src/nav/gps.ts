// The phone's position for the real walk (#65). Positions go only into the route request to our
// own backend; they are never stored or sent anywhere else.
import type { LonLat } from "../api/types";

export const GPS_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  maximumAge: 2000,
  timeout: 20000,
};

export type GpsProblem = "denied" | "weak";

/** Geolocation only works on https:// (or localhost) and where the browser has it. */
export function canUseGps(env: {
  isSecureContext: boolean;
  geolocation?: unknown;
}): boolean {
  return env.isSecureContext && !!env.geolocation;
}

/**
 * Watches the position until the returned function is called. Only a denied permission is final;
 * a timeout or no signal (tunnel, street canyon) is "weak", and the watch keeps waiting.
 */
export function watchGps(
  geo: Geolocation,
  onPosition: (p: LonLat) => void,
  onProblem: (problem: GpsProblem) => void,
): () => void {
  const id = geo.watchPosition(
    (pos) => onPosition([pos.coords.longitude, pos.coords.latitude]),
    (err) => onProblem(err.code === 1 ? "denied" : "weak"),
    GPS_OPTIONS,
  );
  return () => geo.clearWatch(id);
}
