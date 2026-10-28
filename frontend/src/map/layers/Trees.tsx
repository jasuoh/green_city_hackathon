import { useMemo } from "react";
import { START_VIEW } from "../style";
import { useTileLayer } from "../useTileLayer";
import { readDataColors, treesPaint } from "./style";
import { useMapLayer } from "./useMapLayer";

type Props = { visible: boolean; theme: "light" | "dark" };

/** Trees (tree register + OSM) from /api/trees as crowns at their real size, from zoom 15. */
export function Trees({ visible, theme }: Props) {
  useTileLayer("trees", { sourceId: "trees", minZoom: 15, max: 100 });
  const paint = useMemo(
    () => treesPaint(readDataColors(theme), START_VIEW.center[1]),
    [theme],
  );
  useMapLayer({ id: "trees", type: "circle", source: "trees", paint }, visible);
  return null;
}
