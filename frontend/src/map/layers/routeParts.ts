// Pure helpers of the route layers.
import type { FeatureCollection, LineString } from "geojson";
import type { RouteResponse, RouteVariant, Season } from "../../api/types";

type Edges = RouteVariant["geojson"];

/**
 * The parts of the cool & safe route to point out, with the thresholds of the map and the
 * shade strip: sunny parts (shade < 0.3) in summer, shady parts (shade > 0.7) in winter.
 */
export function highlighted(fc: Edges, season: Season): Edges {
  const pick =
    season === "winter" ? (s: number) => s > 0.7 : (s: number) => s < 0.3;
  return {
    ...fc,
    features: fc.features.filter((f) => pick(f.properties.shade)),
  };
}

/** [west, south, east, north] around both routes; null when they have no line. */
export function routeBounds(
  route: Pick<RouteResponse, "fastest" | "cool_safe">,
): [number, number, number, number] | null {
  const coords = [route.fastest, route.cool_safe].flatMap((v) =>
    (v.geojson as FeatureCollection<LineString>).features.flatMap(
      (f) => f.geometry.coordinates,
    ),
  );
  if (!coords.length) return null;
  const lons = coords.map((c) => c[0]);
  const lats = coords.map((c) => c[1]);
  return [
    Math.min(...lons),
    Math.min(...lats),
    Math.max(...lons),
    Math.max(...lats),
  ];
}
