import type { AddLayerObject } from "maplibre-gl";
import { useEffect } from "react";
import { useMap } from "../useMap";
import { beforeIdFor, type DataLayerId } from "./style";

type Spec = {
  id: DataLayerId;
  type: "fill" | "line" | "fill-extrusion" | "circle";
  source: string;
  paint: Record<string, unknown>;
  layout?: Record<string, unknown>; // fixed for the life of the layer, e.g. line-cap
  filter?: unknown[]; // fixed, like layout
  minzoom?: number;
  maxzoom?: number;
};

/** Adds the layer at its place in LAYER_ORDER, keeps its paint current and shows or hides it. */
export function useMapLayer(
  { id, type, source, paint, layout, filter, minzoom, maxzoom }: Spec,
  visible: boolean,
) {
  const map = useMap();

  const fixedKey = JSON.stringify({
    layout: layout ?? {},
    filter,
    minzoom,
    maxzoom,
  });
  useEffect(() => {
    if (!map) return;
    const existing = map.getStyle().layers.map((l) => l.id);
    map.addLayer(
      { id, type, source, ...JSON.parse(fixedKey) } as AddLayerObject,
      beforeIdFor(id, existing),
    );
    return () => {
      // the map may already be removed when the whole view unmounts
      if (map.style && map.getLayer(id)) map.removeLayer(id);
    };
  }, [map, id, type, source, fixedKey]);

  const paintKey = JSON.stringify(paint);
  useEffect(() => {
    if (!map) return;
    for (const [name, value] of Object.entries(JSON.parse(paintKey)))
      map.setPaintProperty(
        id,
        name as Parameters<typeof map.setPaintProperty>[1],
        value as Parameters<typeof map.setPaintProperty>[2],
      );
  }, [map, id, paintKey]);

  useEffect(() => {
    map?.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
  }, [map, id, visible]);
}
