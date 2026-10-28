import { useCallback, useEffect, useRef, useState } from "react";
import { fetchDirections } from "../api/client";
import type { Language, LonLat, Maneuver, RouteResponse } from "../api/types";
import type { ShadeKind } from "../planner/shadeSegments";
import {
  ARRIVED,
  buildTrack,
  headingAt,
  locate,
  nextTurn,
  OFF_ROUTE,
  type PositionSource,
  shadeAt,
  type Track,
  type Turn,
} from "./navMath";

/** What the navigation panel and the camera show; null when not navigating. */
export type NavView = {
  pos: LonLat;
  left: number; // m to the destination
  minutesLeft: number; // at the route's own speed
  heading: number; // map bearing of the direction of travel
  kind: ShadeKind; // here, now
  offRoute: number | null; // m off the route, null when on it
  turn: Turn | null;
  arrived: boolean;
  follow: boolean; // the camera follows the position
  simulated: boolean;
};

export type Navigation = {
  view: NavView | null;
  problem: "navTooShort" | null; // why it could not start
  start: (source: PositionSource, simulated: boolean) => void;
  stop: () => void;
  setFollow: (follow: boolean) => void;
};

type Session = {
  route: RouteResponse;
  resetKey: string;
  track: Track;
  speed: number; // m/s
  maneuvers: Maneuver[];
  s: number; // m walked
  follow: boolean;
  stopSource: () => void;
  abort: AbortController;
};

/**
 * Navigation along the cool & safe route of `route`. Positions come from the source passed to
 * start (a simulation now, GPS in #65). A new route or a new `resetKey` (the route request) ends
 * it, so no timer outlives the route it walks.
 */
export function useNavigation(
  route: RouteResponse | null,
  resetKey: string,
  language: Language,
): Navigation {
  const [view, setView] = useState<NavView | null>(null);
  // the route that was too short to walk; its message goes when the route does
  const [tooShort, setTooShort] = useState<RouteResponse | null>(null);
  const session = useRef<Session | null>(null);

  const stop = useCallback(() => {
    const ss = session.current;
    if (!ss) return;
    session.current = null;
    ss.stopSource();
    ss.abort.abort();
    setView(null);
  }, []);

  const start = useCallback(
    (source: PositionSource, simulated: boolean) => {
      stop();
      if (!route) return;
      const track = buildTrack(route.cool_safe);
      if (track.coords.length < 2 || track.total < ARRIVED) {
        setTooShort(route);
        return;
      }
      const ss: Session = {
        route,
        resetKey,
        track,
        speed: track.total / Math.max(route.cool_safe.time_s, 1),
        maneuvers: [],
        s: 0,
        follow: true,
        stopSource: () => {},
        abort: new AbortController(),
      };
      session.current = ss;
      // without directions there is just no turn line
      fetchDirections(track.coords, route.mode, language, ss.abort.signal).then(
        (d) => (ss.maneuvers = d.maneuvers),
        () => {},
      );

      const onPosition = (pos: LonLat) => {
        if (session.current !== ss) return;
        const at = locate(track, pos, ss.s);
        const on = at.d <= OFF_ROUTE;
        if (on) ss.s = at.s;
        const left = track.total - ss.s;
        const arrived = on && left < ARRIVED;
        if (arrived) ss.stopSource();
        setView({
          pos,
          left,
          minutesLeft: Math.ceil(left / ss.speed / 60),
          heading: headingAt(track, ss.s),
          kind: shadeAt(track, ss.s),
          offRoute: on ? null : at.d,
          turn: on ? nextTurn(ss.maneuvers, track.total, ss.s) : null,
          arrived,
          follow: ss.follow,
          simulated,
        });
      };
      ss.stopSource = source(track, onPosition);
    },
    [route, resetKey, language, stop],
  );

  const setFollow = useCallback((follow: boolean) => {
    const ss = session.current;
    if (!ss || ss.follow === follow) return;
    ss.follow = follow;
    setView((v) => v && { ...v, follow });
  }, []);

  // A new route, mode, time or place ends the walk; so does leaving the page
  useEffect(() => {
    const ss = session.current;
    if (ss && (ss.route !== route || ss.resetKey !== resetKey)) stop();
  }, [route, resetKey, stop]);
  useEffect(() => stop, [stop]);

  const problem = tooShort && tooShort === route ? "navTooShort" : null;
  return { view, problem, start, stop, setFollow };
}
