import type { Map as MapLibreMap } from "maplibre-gl";
import { createContext, useContext } from "react";

/** The map once its style has loaded; null before. Provided by MapView. */
export const MapContext = createContext<MapLibreMap | null>(null);

export function useMap(): MapLibreMap | null {
  return useContext(MapContext);
}
