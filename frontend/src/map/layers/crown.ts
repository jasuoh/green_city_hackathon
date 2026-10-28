// Tree crowns at their real size: metres on the ground to pixels on the screen.

const EARTH_CIRCUMFERENCE = 40075016.686; // m at the equator (Web Mercator)
const TILE_SIZE = 512; // px, maplibre's world size at zoom 0

/** Metres per degree of latitude (and of longitude at the equator). */
export const metresPerDegreeLat = EARTH_CIRCUMFERENCE / 360;

/** Screen pixels per metre on the ground at `zoom` and latitude `lat` (Web Mercator). */
export function pixelsPerMetre(zoom: number, lat: number): number {
  return (
    (TILE_SIZE * 2 ** zoom) /
    (EARTH_CIRCUMFERENCE * Math.cos((lat * Math.PI) / 180))
  );
}

/**
 * circle-radius expression: half the crown diameter (`crown_d`, m) in pixels. Exponential base 2
 * between zoom 15 and 22 matches the map scale exactly; the latitude is fixed (the city is small).
 */
export function crownRadius(lat: number) {
  const at = (zoom: number) => [
    "*",
    ["get", "crown_d"],
    pixelsPerMetre(zoom, lat) / 2,
  ];
  return ["interpolate", ["exponential", 2], ["zoom"], 15, at(15), 22, at(22)];
}
