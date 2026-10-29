import type { FeatureCollection } from "geojson";
import type { GeoJSONSource } from "maplibre-gl";
import { useEffect, useMemo } from "react";
import { fetchTile } from "../api/client";
import type { TileLayer } from "../api/types";
import { createLimiter, createTileLoader, visibleTiles } from "./tiles";
import { useMap } from "./useMap";

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
// Shared by every tile layer: of the browser's six connections, two stay free for search and route
const tileRequests = createLimiter(4);

type Options = {
  sourceId: string;
  minZoom: number; // below it the source is empty
  max: number; // at most this many tiles, nearest to the centre first
  time?: string; // shadows only
  prefetch?: readonly string[]; // times whose tiles load into the cache after `time`'s are shown
  transform?: (fc: FeatureCollection) => FeatureCollection; // applied before the source gets it; keep it stable
};

/**
 * Keeps the GeoJSON source `sourceId` filled with the visible tiles of `layer`: on every map move
 * and when `time` changes. Tiles are cached per time; a newer load aborts the older one, and with
 * it the prefetch of the `prefetch` times.
 */
export function useTileLayer(
  layer: TileLayer,
  { sourceId, minZoom, max, time, prefetch, transform }: Options,
): void {
  const map = useMap();
  const load = useMemo(
    () =>
      createTileLoader((x, y, t, signal) =>
        tileRequests(() => fetchTile(layer, x, y, t, signal), signal),
      ),
    [layer],
  );

  useEffect(() => {
    if (!map) return;
    if (!map.getSource(sourceId))
      map.addSource(sourceId, { type: "geojson", data: EMPTY });
    let controller: AbortController | undefined;

    const update = () => {
      controller?.abort();
      const source = map.getSource<GeoJSONSource>(sourceId);
      if (!source) return;
      if (map.getZoom() < minZoom) {
        source.setData(EMPTY);
        return;
      }
      const b = map.getBounds();
      const c = map.getCenter();
      const tiles = visibleTiles(
        [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()],
        [c.lng, c.lat],
        max,
      );
      const { signal } = (controller = new AbortController());
      load(tiles, time, signal)
        .then((fc) => {
          source.setData(transform ? transform(fc) : fc);
          for (const t of prefetch ?? [])
            load(tiles, t, signal).catch(() => {}); // only warms the cache
        })
        .catch((e: unknown) => {
          if ((e as Error).name !== "AbortError")
            console.warn(`${layer} tiles:`, e);
        });
    };

    update();
    map.on("moveend", update);
    return () => {
      map.off("moveend", update);
      controller?.abort();
    };
  }, [map, load, layer, sourceId, minZoom, max, time, prefetch, transform]);
}
