import type { FeatureCollection } from "geojson";
import type { GeoJSONSource } from "maplibre-gl";
import { useEffect } from "react";
import { useMap } from "./useMap";

/** A GeoJSON source whose data comes from the app (not from tiles). Call before its layers. */
export function useGeoJsonSource(id: string, data: FeatureCollection): void {
  const map = useMap();
  useEffect(() => {
    if (!map) return;
    const source = map.getSource<GeoJSONSource>(id);
    if (source) source.setData(data);
    else map.addSource(id, { type: "geojson", data });
  }, [map, id, data]);
}
