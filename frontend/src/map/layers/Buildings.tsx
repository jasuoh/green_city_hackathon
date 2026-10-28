import { useMemo } from "react";
import { useTileLayer } from "../useTileLayer";
import { buildingsPaint, readDataColors } from "./style";
import { useMapLayer } from "./useMapLayer";

type Props = { visible: boolean; theme: "light" | "dark" };

/** 3D buildings (LoD2 heights) from /api/buildings, from zoom 15. */
export function Buildings({ visible, theme }: Props) {
  useTileLayer("buildings", { sourceId: "buildings", minZoom: 15, max: 100 });
  const paint = useMemo(() => buildingsPaint(readDataColors(theme)), [theme]);
  useMapLayer(
    { id: "buildings", type: "fill-extrusion", source: "buildings", paint },
    visible,
  );
  return null;
}
