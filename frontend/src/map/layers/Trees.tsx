import { useMemo } from "react";
import { START_VIEW } from "../style";
import { useTileLayer } from "../useTileLayer";
import {
  readDataColors,
  treeCrownsPaint,
  treesPaint,
  treeTrunksPaint,
} from "./style";
import { treeModels } from "./treeModels";
import { useMapLayer } from "./useMapLayer";

type Props = { visible: boolean; theme: "light" | "dark" };

const MODELS_ZOOM = 16; // flat crowns below, 3D trees from here

/**
 * Trees (tree register + OSM) from /api/trees at their real size, from zoom 15: flat crowns, and
 * from zoom 16 low-poly 3D trees (trunk and crown) that stand next to the buildings when tilted.
 */
export function Trees({ visible, theme }: Props) {
  useTileLayer("trees", {
    sourceId: "trees",
    minZoom: 15,
    max: 100,
    transform: treeModels,
  });
  const colors = useMemo(() => readDataColors(theme), [theme]);
  const flat = useMemo(
    () => treesPaint(colors, START_VIEW.center[1]),
    [colors],
  );
  const trunks = useMemo(() => treeTrunksPaint(colors), [colors]);
  const crowns = useMemo(() => treeCrownsPaint(colors), [colors]);
  useMapLayer(
    {
      id: "trees",
      type: "circle",
      source: "trees",
      paint: flat,
      filter: ["==", ["geometry-type"], "Point"],
      maxzoom: MODELS_ZOOM,
    },
    visible,
  );
  useMapLayer(
    {
      id: "tree-trunks",
      type: "fill-extrusion",
      source: "trees",
      paint: trunks,
      filter: ["==", ["get", "part"], "trunk"],
      minzoom: MODELS_ZOOM,
    },
    visible,
  );
  useMapLayer(
    {
      id: "tree-crowns",
      type: "fill-extrusion",
      source: "trees",
      paint: crowns,
      filter: ["==", ["get", "part"], "crown"],
      minzoom: MODELS_ZOOM,
    },
    visible,
  );
  return null;
}
