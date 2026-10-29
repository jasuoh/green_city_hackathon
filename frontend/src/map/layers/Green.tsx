import type { FeatureCollection } from "geojson";
import { useEffect, useMemo, useState } from "react";
import { fetchGreen } from "../../api/client";
import type { MapSeason } from "../season";
import { useGeoJsonSource } from "../useGeoJsonSource";
import { greenPaint, readDataColors } from "./style";
import { useMapLayer } from "./useMapLayer";

type Props = {
  visible: boolean;
  theme: "light" | "dark";
  season: MapSeason;
};

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };

/**
 * Parks, meadows, woods, gardens and water (OSM) from /api/green: the whole city loaded once, so
 * it shows at every zoom (the river and the parks give the map its colour from the start view).
 */
export function Green({ visible, theme, season }: Props) {
  const [data, setData] = useState(EMPTY);
  useEffect(() => {
    const controller = new AbortController();
    // without green areas the map and the routes still work
    fetchGreen(controller.signal).then(setData, () => {});
    return () => controller.abort();
  }, []);
  useGeoJsonSource("green", data);
  const paint = useMemo(
    () => greenPaint(readDataColors(theme), season),
    [theme, season],
  );
  useMapLayer({ id: "green", type: "fill", source: "green", paint }, visible);
  return null;
}
