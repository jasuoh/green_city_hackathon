// Types of the backend API (docs/decisions/0002-live-shade-and-api.md). Times are local
// Europe/Berlin as "YYYY-MM-DDTHH:MM"; coordinates are [lon, lat] in WGS84.
import type { FeatureCollection, LineString } from "geojson";

export type LonLat = [number, number];
export type Mode = "bike" | "walk";
export type Season = "summer" | "winter";
export type Language = "de" | "en";

/** Weights of the cool & safe cost (ADR 0001); walking uses only w_heat. */
export type Weights = {
  w_heat: number;
  w_danger: number;
  w_pm: number;
  w_rough: number;
};

export type RouteVariant = {
  /** One feature per edge; `danger` is null on foot (no ATRAI data). */
  geojson: FeatureCollection<
    LineString,
    { shade: number; danger: number | null }
  >;
  length_m: number;
  time_s: number;
  /** Share of the route in shade, 0..1. */
  shade: number;
  danger: number | null;
  measured_share: number | null;
};

export type RouteResponse = {
  time: string;
  mode: Mode;
  season: Season;
  /** Asked for in rain: `shade` is then the cover overhead (tree crowns, passages). */
  rain?: boolean;
  sun: { elevation: number; azimuth: number };
  fastest: RouteVariant;
  cool_safe: RouteVariant;
};

export type Place = {
  label: string;
  lon: number;
  lat: number;
  gps?: boolean; // the phone's own position (the real walk, #65): never put into a link
};

/** An important place of Heilbronn (/api/places) for quick start and destination. */
export type NamedPlace = {
  id: string;
  name: Record<Language, string>;
  category: string;
  lon: number;
  lat: number;
};

export type Maneuver = { instruction: string; length_m: number };
export type DirectionsResponse = { maneuvers: Maneuver[]; source: string };

/** Map layers served per grid tile (x = floor(lon / 0.006), y = floor(lat / 0.004)). */
export type TileLayer =
  "shadows" | "buildings" | "danger" | "trees" | "green" | "air";

/** One hour of /api/weather; values are null when Bright Sky has none (e.g. no probability
 * for measured hours). `time` is local "HH:MM". */
export type WeatherHour = {
  time: string;
  timestamp: string;
  temperature_c: number | null;
  cloud_cover: number | null;
  precipitation_mm: number | null;
  precipitation_probability: number | null;
  sunshine_min: number | null;
  wind_speed_kmh: number | null;
  wind_direction: number | null;
  condition: string | null;
  icon: string | null;
  /** Measured (past hours) rather than forecast. */
  observed: boolean;
};

/** /api/health: which shade data the backend runs on (the whole city, the demo area, the sample, none). */
export type Health = {
  status: string;
  data: "full" | "demo" | "sample" | "missing";
};

/** /api/weather?date=…: every hour of one day in Heilbronn (DWD data via Bright Sky). */
export type WeatherDay = {
  date: string;
  source: string;
  attribution: string;
  hours: WeatherHour[];
};

/** One radar frame: rain in mm/h per grid cell, rows from north to south, columns west to east. */
export type RadarFrame = { time: string; mm_h: number[][] };

/** /api/radar: the rain nowcast for the next two hours in 5-minute frames (DWD via Bright Sky);
 * `corners` in the order of a MapLibre image source (top left, top right, bottom right, bottom
 * left). `demo` marks the made-up rain front. */
export type Radar = {
  frames: RadarFrame[];
  corners: LonLat[];
  rows: number;
  cols: number;
  attribution: string;
  demo: boolean;
};
