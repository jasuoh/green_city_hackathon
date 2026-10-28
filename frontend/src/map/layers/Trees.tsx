import type { FeatureCollection } from "geojson";
import { useCallback, useEffect, useMemo, useState } from "react";
import { sunPosition } from "../../app/sun";
import { START_VIEW } from "../style";
import { useGeoJsonSource } from "../useGeoJsonSource";
import { useMap } from "../useMap";
import { useTileLayer } from "../useTileLayer";
import { beforeIdFor, readDataColors, shadowsPaint, treesPaint } from "./style";
import type { TreeLayer } from "./treeLayer";
import { treePlacements, trunkShadows, withSizes } from "./treeModels";
import { useMapLayer } from "./useMapLayer";

type Props = {
  visible: boolean;
  shadows: boolean; // the shadows layer is on: then the trunks cast theirs too
  theme: "light" | "dark";
  time: string; // YYYY-MM-DDTHH:MM, Europe/Berlin
};

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const MODELS_ZOOM = 16; // flat crowns below, 3D trees from here
const MODELS_ID = "tree-models";
const TRUNK_SHADOWS_ID = "tree-trunk-shadows";

/**
 * Trees (tree register + OSM) from /api/trees at their real size, from zoom 15: flat crowns, and
 * from zoom 16 the low-poly tree model (treeLayer.ts) next to the buildings when tilted, with
 * the shadows of their trunks at `time` (drawn only; the router's shade has the crowns).
 */
export function Trees({ visible, shadows, theme, time }: Props) {
  const map = useMap();
  const [models, setModels] = useState<TreeLayer | null>(null);
  const [trees, setTrees] = useState<FeatureCollection>(EMPTY);

  // Every tile load: the trees with their sizes, for the circles, the models and the trunk shadows
  const transform = useCallback((fc: FeatureCollection) => {
    const sized = withSizes(fc);
    setTrees(sized);
    return sized;
  }, []);
  useTileLayer("trees", {
    sourceId: "trees",
    minZoom: 15,
    max: 100,
    transform,
  });

  const colors = useMemo(() => readDataColors(theme), [theme]);
  const flat = useMemo(
    () => treesPaint(colors, START_VIEW.center[1]),
    [colors],
  );
  useMapLayer(
    {
      id: "trees",
      type: "circle",
      source: "trees",
      paint: flat,
      maxzoom: MODELS_ZOOM,
    },
    visible,
  );

  const sun = useMemo(() => sunPosition(time, ...START_VIEW.center), [time]);
  const trunks = useMemo(() => trunkShadows(trees, sun), [trees, sun]);
  useGeoJsonSource(TRUNK_SHADOWS_ID, trunks);
  const trunkPaint = useMemo(() => shadowsPaint(colors), [colors]);
  useMapLayer(
    {
      id: TRUNK_SHADOWS_ID,
      type: "fill",
      source: TRUNK_SHADOWS_ID,
      paint: trunkPaint,
      minzoom: MODELS_ZOOM,
    },
    visible && shadows,
  );

  // three.js loads only when the trees layer is first on the map
  useEffect(() => {
    if (!map) return;
    let added = false;
    let cancelled = false;
    import("./treeLayer")
      .then(({ createTreeLayer }) => {
        if (cancelled) return;
        const layer = createTreeLayer(
          MODELS_ID,
          START_VIEW.center,
          MODELS_ZOOM,
        );
        const existing = map.getStyle().layers.map((l) => l.id);
        map.addLayer(layer, beforeIdFor(MODELS_ID, existing));
        added = true;
        setModels(layer);
      })
      .catch((e: unknown) => console.warn("tree models:", e));
    return () => {
      cancelled = true;
      setModels(null);
      // the map may already be removed when the whole view unmounts
      if (added && map.style && map.getLayer(MODELS_ID))
        map.removeLayer(MODELS_ID);
    };
  }, [map]);

  useEffect(() => {
    models?.setTrees(treePlacements(trees, START_VIEW.center));
  }, [models, trees]);
  useEffect(() => {
    models?.setColors(colors.tree, colors.treeTrunk);
  }, [models, colors]);
  useEffect(() => {
    models?.setVisible(visible);
  }, [models, visible]);
  return null;
}
