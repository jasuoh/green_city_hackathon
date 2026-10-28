import { useMemo } from "react";
import { useTileLayer } from "../useTileLayer";
import { greenPaint, readDataColors } from "./style";
import { useMapLayer } from "./useMapLayer";

type Props = { visible: boolean; theme: "light" | "dark" };

/** Parks, meadows, woods and gardens (OSM) from /api/green, from zoom 15, below the shadows. */
export function Green({ visible, theme }: Props) {
  useTileLayer("green", { sourceId: "green", minZoom: 15, max: 100 });
  const paint = useMemo(() => greenPaint(readDataColors(theme)), [theme]);
  useMapLayer({ id: "green", type: "fill", source: "green", paint }, visible);
  return null;
}
