import { useCallback, useEffect, useRef, useState } from "react";
import { fetchDirections } from "../api/client";
import type { Language, LonLat, Maneuver, RouteResponse } from "../api/types";
import type { ShadeKind } from "../planner/shadeSegments";
import { canUseGps, watchGps } from "./gps";
import { liveSlot, shouldReroute, TICK_MS } from "./live";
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
  rerouteFailed: boolean; // the new route from here failed: still on the old one
};

/** Why a walk could not start or ended early. */
export type NavProblem = "navTooShort" | "navNeedsHttps" | "navDenied";

export type Navigation = {
  view: NavView | null;
  route: RouteResponse | null; // the route walked (the old one until a new one arrives)
  waiting: "navLocating" | "navWeakGps" | null; // the real walk before the first position
  problem: NavProblem | null;
  start: (source: PositionSource, simulated: boolean) => void;
  startLive: () => void;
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
  abort: AbortController; // the directions of the current route
  live: boolean; // GPS: new routes replace the route instead of ending the walk
  off: number; // positions off the route in a row
  rerouted: number; // ms, the last new route asked for
  rerouteFailed: boolean;
  lastPos: LonLat | null;
  arrived: boolean;
};

/**
 * Navigation along the cool & safe route of `route`. Positions come from the source passed to
 * start (the simulation) or from GPS (startLive, #65). A simulated walk ends with a new route or a
 * new `resetKey` (the route request), so no timer outlives the route it walks. The real walk asks
 * `replan` for a new route from where you are and for now (at the first position, off the route,
 * and when the live time moves on past `when`), and follows each new route as it arrives.
 */
export function useNavigation(
  route: RouteResponse | null,
  resetKey: string,
  language: Language,
  replan: (pos: LonLat) => void,
  when: string, // the map's date and time, YYYY-MM-DDTHH:MM
): Navigation {
  const [view, setView] = useState<NavView | null>(null);
  const [walked, setWalked] = useState<RouteResponse | null>(null);
  const [waiting, setWaiting] = useState<Navigation["waiting"]>(null);
  // why the last walk could not start or ended; its message goes when the route does
  const [problem, setProblem] = useState<{
    route: RouteResponse | null;
    kind: NavProblem;
  } | null>(null);
  const session = useRef<Session | null>(null);
  const latest = useRef({ replan, when, language });
  useEffect(() => {
    latest.current = { replan, when, language };
  });

  const stop = useCallback(() => {
    const ss = session.current;
    if (!ss) return;
    session.current = null;
    ss.stopSource();
    ss.abort.abort();
    setView(null);
    setWalked(null);
    setWaiting(null);
  }, []);

  /** Walks `r` from now on; directions are fetched again for it. */
  const follow = useCallback((ss: Session, r: RouteResponse) => {
    ss.abort.abort();
    ss.route = r;
    ss.track = buildTrack(r.cool_safe);
    ss.speed = ss.track.total / Math.max(r.cool_safe.time_s, 1);
    ss.maneuvers = [];
    ss.s = 0;
    ss.abort = new AbortController();
    setWalked(r);
    // without directions there is just no turn line
    fetchDirections(
      ss.track.coords,
      r.mode,
      latest.current.language,
      ss.abort.signal,
    ).then(
      (d) => (ss.maneuvers = d.maneuvers),
      () => {},
    );
  }, []);

  const reroute = useCallback((ss: Session, pos: LonLat) => {
    ss.rerouted = Date.now();
    ss.off = 0;
    latest.current.replan(pos);
  }, []);

  const onPosition = useCallback(
    (ss: Session, pos: LonLat) => {
      if (session.current !== ss || ss.arrived) return;
      ss.lastPos = pos;
      const { track } = ss;
      // a route of one point (you are at the destination) has nothing to locate on
      const at =
        track.coords.length < 2 ? { s: 0, d: 0 } : locate(track, pos, ss.s);
      const on = at.d <= OFF_ROUTE;
      if (on) {
        ss.s = at.s;
        ss.off = 0;
      } else if (ss.live && shouldReroute(++ss.off, ss.rerouted, Date.now()))
        reroute(ss, pos);
      const left = track.total - ss.s;
      const arrived = on && left < ARRIVED;
      if (arrived) {
        ss.arrived = true;
        ss.stopSource();
      }
      setWaiting(null);
      setView({
        pos,
        left,
        minutesLeft: Math.ceil(left / ss.speed / 60),
        heading: track.coords.length < 2 ? 0 : headingAt(track, ss.s),
        kind: shadeAt(track, ss.s),
        offRoute: on ? null : at.d,
        turn: on ? nextTurn(ss.maneuvers, track.total, ss.s) : null,
        arrived,
        follow: ss.follow,
        simulated: !ss.live,
        rerouteFailed: ss.rerouteFailed,
      });
    },
    [reroute],
  );

  const begin = useCallback(
    (r: RouteResponse, live: boolean): Session => {
      const ss: Session = {
        route: r,
        resetKey,
        track: buildTrack(r.cool_safe),
        speed: 1,
        maneuvers: [],
        s: 0,
        follow: true,
        stopSource: () => {},
        abort: new AbortController(),
        live,
        off: 0,
        rerouted: 0,
        rerouteFailed: false,
        lastPos: null,
        arrived: false,
      };
      session.current = ss;
      follow(ss, r);
      return ss;
    },
    [resetKey, follow],
  );

  const start = useCallback(
    (source: PositionSource, simulated: boolean) => {
      stop();
      if (!route) return;
      const track = buildTrack(route.cool_safe);
      if (track.coords.length < 2 || track.total < ARRIVED) {
        setProblem({ route, kind: "navTooShort" });
        return;
      }
      const ss = begin(route, !simulated);
      ss.stopSource = source(ss.track, (pos) => onPosition(ss, pos));
    },
    [route, stop, begin, onPosition],
  );

  const startLive = useCallback(() => {
    stop();
    if (!route) return;
    const env = {
      isSecureContext: window.isSecureContext,
      geolocation: navigator.geolocation,
    };
    if (!canUseGps(env)) {
      setProblem({ route, kind: "navNeedsHttps" });
      return;
    }
    const ss = begin(route, true);
    setWaiting("navLocating");
    let first = true;
    const stopWatch = watchGps(
      navigator.geolocation,
      (pos) => {
        if (session.current !== ss) return;
        onPosition(ss, pos);
        // the route from here and for now
        if (first) reroute(ss, pos);
        first = false;
      },
      (gpsProblem) => {
        if (session.current !== ss) return;
        if (gpsProblem === "denied") {
          const r = ss.route;
          stop();
          setProblem({ route: r, kind: "navDenied" });
        } else if (!ss.lastPos) setWaiting("navWeakGps");
      },
    );
    // the live time: shadows and the route move on with the clock
    const tick = setInterval(() => {
      if (session.current !== ss || !ss.lastPos) return;
      const now = liveSlot(new Date());
      if (`${now.date}T${now.time}` !== latest.current.when)
        reroute(ss, ss.lastPos);
    }, TICK_MS);
    ss.stopSource = () => {
      stopWatch();
      clearInterval(tick);
    };
  }, [route, stop, begin, onPosition, reroute]);

  const setFollow = useCallback((follow: boolean) => {
    const ss = session.current;
    if (!ss || ss.follow === follow) return;
    ss.follow = follow;
    setView((v) => v && { ...v, follow });
  }, []);

  // A new route, mode, time or place ends a simulated walk; the real walk follows each new route,
  // and keeps the old one when the new one failed. Leaving the page ends both.
  useEffect(() => {
    const ss = session.current;
    if (!ss) return;
    if (!ss.live) {
      if (ss.route !== route || ss.resetKey !== resetKey) stop();
      return;
    }
    if (ss.arrived) return;
    if (route && route !== ss.route) {
      ss.rerouteFailed = false;
      follow(ss, route);
    } else if (!route) ss.rerouteFailed = true;
    else return;
    if (ss.lastPos) onPosition(ss, ss.lastPos);
  }, [route, resetKey, stop, follow, onPosition]);
  useEffect(() => stop, [stop]);

  return {
    view,
    route: walked,
    waiting,
    problem: problem && problem.route === route ? problem.kind : null,
    start,
    startLive,
    stop,
    setFollow,
  };
}
