import { useEffect, useState } from "react";
import { fetchRoute, type RouteQuery } from "../api/client";
import type { RouteResponse } from "../api/types";
import { type AppState, useApp } from "../app/state";
import { berlinToUtc } from "../app/sun";
import { latest, STALE } from "../latest";
import { rainOnTheWay } from "../rain/rainMath";

/** The route request for the current state; null until start and destination are set. */
export function routeRequest(state: AppState): RouteQuery | null {
  const { start, end } = state;
  if (!start || !end) return null;
  const time = `${state.date}T${state.routeTime}`;
  // the radar sees rain at start or destination when leaving: the route looks for cover
  const rain =
    state.radar &&
    rainOnTheWay(
      state.radar,
      berlinToUtc(time),
      [start.lon, start.lat],
      [end.lon, end.lat],
      state.mode,
    );
  return {
    from: [start.lon, start.lat],
    to: [end.lon, end.lat],
    time,
    season: state.season,
    mode: state.mode,
    ...(rain && { rain: true }),
  };
}

export type RouteStatus =
  { state: "idle" | "loading" | "ready" } | { state: "error"; error: unknown };

/**
 * Fetches the route whenever the request changes; a newer request aborts the older one, and an
 * older answer that arrives anyway is dropped. The status is derived from which request the last
 * answer belongs to.
 */
export function useRoute(): RouteStatus {
  const { state, dispatch } = useApp();
  const query = routeRequest(state);
  const key = query && JSON.stringify(query);
  const [answered, setAnswered] = useState<{ key: string; error?: unknown }>();
  const [newest] = useState(latest<RouteResponse>);

  useEffect(() => {
    if (!key) {
      dispatch({ type: "setRoute", route: null });
      return;
    }
    const controller = new AbortController();
    newest(fetchRoute(JSON.parse(key) as RouteQuery, controller.signal))
      .then((route) => {
        if (route === STALE) return;
        dispatch({ type: "setRoute", route });
        setAnswered({ key });
      })
      .catch((error: unknown) => {
        if ((error as Error).name === "AbortError") return;
        dispatch({ type: "setRoute", route: null });
        setAnswered({ key, error });
      });
    return () => controller.abort();
  }, [key, dispatch, newest]);

  if (!key) return { state: "idle" };
  if (answered?.key !== key) return { state: "loading" };
  return answered.error === undefined
    ? { state: "ready" }
    : { state: "error", error: answered.error };
}
