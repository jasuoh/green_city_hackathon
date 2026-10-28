import type { FeatureCollection } from "geojson";
import type { LonLat } from "../api/types";

/** The route's edges as one line for /api/directions, each shared point once. */
export function routeLine(fc: FeatureCollection): LonLat[] {
  const line: LonLat[] = [];
  for (const f of fc.features) {
    if (f.geometry.type !== "LineString") continue;
    for (const [lon, lat] of f.geometry.coordinates) {
      const last = line.at(-1);
      if (!last || last[0] !== lon || last[1] !== lat) line.push([lon, lat]);
    }
  }
  return line;
}
