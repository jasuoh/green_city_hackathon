// The backend's lon/lat tile grid (backend/app/shade.py: TILE_LON, TILE_LAT), about 440 × 445 m
// in Heilbronn, and a loader that fetches the visible tiles of one layer and merges them.
import type { Feature, FeatureCollection } from "geojson";
import type { LonLat } from "../api/types";

export const TILE_LON = 0.006;
export const TILE_LAT = 0.004;

export type Tile = { x: number; y: number };

export function tileOf(lon: number, lat: number): Tile {
  return { x: Math.floor(lon / TILE_LON), y: Math.floor(lat / TILE_LAT) };
}

/** Tiles covering `bounds` [west, south, east, north], nearest to `center` first, at most `max`. */
export function visibleTiles(
  bounds: [number, number, number, number],
  center: LonLat,
  max: number,
): Tile[] {
  const [w, s, e, n] = bounds;
  const lo = tileOf(w, s);
  const hi = tileOf(e, n);
  const tiles: Tile[] = [];
  for (let x = lo.x; x <= hi.x; x++)
    for (let y = lo.y; y <= hi.y; y++) tiles.push({ x, y });
  // distance from the tile centre, in tile units scaled to metres (lon tiles are a bit narrower)
  const dist = ({ x, y }: Tile) =>
    Math.hypot(
      ((x + 0.5) * TILE_LON - center[0]) * 0.66,
      (y + 0.5) * TILE_LAT - center[1],
    );
  return tiles.sort((a, b) => dist(a) - dist(b)).slice(0, max);
}

export type TileFetcher = (
  x: number,
  y: number,
  time: string | undefined,
  signal?: AbortSignal,
) => Promise<FeatureCollection>;

const MAX_CACHED = 2000; // tiles × times; oldest dropped first

/**
 * Loads tiles through `fetchTile`, caches each tile per time, and merges them into one collection.
 * A failed tile is left out (and tried again on the next load); an aborted load rejects.
 */
export function createTileLoader(fetchTile: TileFetcher) {
  const cache = new Map<string, Feature[]>();
  return async function load(
    tiles: Tile[],
    time?: string,
    signal?: AbortSignal,
  ): Promise<FeatureCollection> {
    const key = (t: Tile) => `${t.x}/${t.y}@${time ?? ""}`;
    await Promise.allSettled(
      tiles
        .filter((t) => !cache.has(key(t)))
        .map(async (t) => {
          const fc = await fetchTile(t.x, t.y, time, signal);
          if (signal?.aborted) return;
          cache.set(key(t), fc.features);
          if (cache.size > MAX_CACHED)
            cache.delete(cache.keys().next().value as string);
        }),
    );
    if (signal?.aborted)
      throw new DOMException("tile load aborted", "AbortError");
    return {
      type: "FeatureCollection",
      features: tiles.flatMap((t) => cache.get(key(t)) ?? []),
    };
  };
}

/**
 * Runs at most `max` tasks at once, the others in order as slots free. A browser opens only six
 * connections per host on HTTP/1.1: capping the map's tile requests keeps some free, so an
 * address search or a route does not wait behind hundreds of tiles (#80). A task whose `signal`
 * aborts while it waits leaves the queue at once and never starts.
 */
export function createLimiter(max: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return function run<T>(
    task: () => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const aborted = () =>
        reject(new DOMException("tile request aborted", "AbortError"));
      if (signal?.aborted) return aborted();
      const start = () => {
        signal?.removeEventListener("abort", onAbort);
        running++;
        // through a promise, so a task that throws at once frees its slot too
        Promise.resolve()
          .then(task)
          .then(resolve, reject)
          .finally(() => {
            running--;
            waiting.shift()?.();
          });
      };
      const onAbort = () => {
        const i = waiting.indexOf(start);
        if (i >= 0) waiting.splice(i, 1);
        aborted();
      };
      if (running < max) return start();
      waiting.push(start);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  };
}
