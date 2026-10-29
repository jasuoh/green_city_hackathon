// Typed client for the backend API. Same origin in dev (Vite proxies /api) and in production.
import type { Feature, FeatureCollection } from "geojson";
import type {
  DirectionsResponse,
  Health,
  Language,
  LonLat,
  Mode,
  NamedPlace,
  Place,
  Radar,
  RouteResponse,
  Season,
  TileLayer,
  WeatherDay,
  Weights,
} from "./types";

export const DEFAULT_WEIGHTS: Weights = {
  w_heat: 1.0,
  w_danger: 1.5,
  w_pm: 0.5,
  w_rough: 0.5,
};

/** A non-2xx answer; `detail` is the backend's message (FastAPI `detail`) or the status text. */
export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(`${status}: ${detail}`);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = await res.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // not JSON (e.g. a proxy error page): keep the status text
    }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

export type RouteQuery = {
  from: LonLat;
  to: LonLat;
  time: string;
  season: Season;
  mode: Mode;
  weights?: Weights;
  /** It rains on the way: the cool route looks for cover instead of shade. */
  rain?: boolean;
};

/** Fastest and cool & safe route, shade computed for `time`. */
export function fetchRoute(
  q: RouteQuery,
  signal?: AbortSignal,
): Promise<RouteResponse> {
  const w = q.weights ?? DEFAULT_WEIGHTS;
  const params = new URLSearchParams({
    from: q.from.join(","),
    to: q.to.join(","),
    time: q.time,
    season: q.season,
    mode: q.mode,
    w_heat: String(w.w_heat),
    w_danger: String(w.w_danger),
    w_pm: String(w.w_pm),
    w_rough: String(w.w_rough),
  });
  if (q.rain) params.set("rain", "true");
  return request(`/api/route?${params}`, { signal });
}

/** Up to five places in Heilbronn (Nominatim through the backend); call on submit only. */
export function searchPlaces(
  q: string,
  lang: Language = "de",
  signal?: AbortSignal,
): Promise<Place[]> {
  return request(`/api/geocode?${new URLSearchParams({ q, lang })}`, {
    signal,
  });
}

/** The important places of Heilbronn (station, town hall, campus, parks …). */
export function fetchPlaces(signal?: AbortSignal): Promise<NamedPlace[]> {
  return request("/api/places", { signal });
}

/** Turn-by-turn instructions snapped to the route. */
export function fetchDirections(
  coords: LonLat[],
  mode: Mode,
  language: Language,
  signal?: AbortSignal,
): Promise<DirectionsResponse> {
  return request("/api/directions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ coords, mode, language }),
    signal,
  });
}

/** All green areas and water of the city in one collection (about 130 KB gzipped). */
export function fetchGreen(signal?: AbortSignal): Promise<FeatureCollection> {
  return request("/api/green", { signal });
}

/** Which data the backend runs on. */
export function fetchHealth(signal?: AbortSignal): Promise<Health> {
  return request("/api/health", { signal });
}

/** Hourly weather of one day (YYYY-MM-DD); 404 when there is no data for that day. */
export function fetchWeather(
  date: string,
  signal?: AbortSignal,
): Promise<WeatherDay> {
  return request(`/api/weather?${new URLSearchParams({ date })}`, { signal });
}

/** The rain nowcast for the next two hours; `demo` asks for the made-up rain front. */
export function fetchRadar(
  demo: boolean,
  signal?: AbortSignal,
): Promise<Radar> {
  return request(`/api/radar${demo ? "?demo=1" : ""}`, { signal });
}

/** One grid tile of a map layer as a FeatureCollection; `time` is needed for shadows only. */
export async function fetchTile(
  layer: TileLayer,
  x: number,
  y: number,
  time?: string,
  signal?: AbortSignal,
): Promise<FeatureCollection> {
  const query = time ? `?${new URLSearchParams({ time })}` : "";
  const url = `/api/${layer}/${x}/${y}${query}`;
  if (layer !== "shadows") return request<FeatureCollection>(url, { signal });
  // shadows: one Feature per tile, geometry null when the tile has no shadow
  const shadow = await request<Feature>(url, { signal });
  return {
    type: "FeatureCollection",
    features: shadow.geometry ? [shadow] : [],
  };
}
