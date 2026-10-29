import type { FeatureCollection } from "geojson";
import { useEffect, useMemo, useRef, useState } from "react";
import type { MapSeason } from "../season";
import { START_VIEW } from "../style";
import { useMap } from "../useMap";
import { useTileLayer } from "../useTileLayer";
import { beforeIdFor, readDataColors, seasonLook, treesPaint } from "./style";
import type { TreeLayer } from "./treeLayer";
import { treePlacements, withSizes } from "./treeModels";
import { useMapLayer } from "./useMapLayer";

type Props = {
  visible: boolean;
  theme: "light" | "dark";
  season: MapSeason;
};

const MODELS_ZOOM = 16; // flat crowns below, 3D trees from here
const MODELS_ID = "tree-models";

/**
 * Trees (tree register + OSM) from /api/trees at their real size, from zoom 15: flat crowns, and
 * from zoom 16 the low-poly tree model (treeLayer.ts) next to the buildings when tilted.
 * Their colours follow `season` (paint only: a new date reloads nothing).
 */
export function Trees({ visible, theme, season }: Props) {
  const map = useMap();
  const [models, setModels] = useState<TreeLayer | null>(null);
  const latest = useRef<FeatureCollection | null>(null);

  // Every tile load: sizes for the circles, placements for the models
  const transform = useMemo(
    () => (fc: FeatureCollection) => {
      const trees = withSizes(fc);
      latest.current = trees;
      models?.setTrees(treePlacements(trees, START_VIEW.center));
      return trees;
    },
    [models],
  );
  useTileLayer("trees", {
    sourceId: "trees",
    minZoom: 15,
    max: 100,
    transform,
  });

  const colors = useMemo(() => readDataColors(theme), [theme]);
  const flat = useMemo(
    () => treesPaint(colors, START_VIEW.center[1], season),
    [colors, season],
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
        if (latest.current)
          layer.setTrees(treePlacements(latest.current, START_VIEW.center));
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
    const look = seasonLook(colors, season);
    models?.setColors(look.crowns, colors.treeTrunk, look.modelOpacity);
  }, [models, colors, season]);
  useEffect(() => {
    models?.setVisible(visible);
  }, [models, visible]);
  return null;
}
