import type { FeatureCollection } from "geojson";
import { useEffect, useMemo, useRef } from "react";
import type { RouteResponse } from "../../api/types";
import { useGeoJsonSource } from "../useGeoJsonSource";
import { useMap } from "../useMap";
import { highlighted, routeBounds } from "./routeParts";
import {
  FAST_OFFSET,
  readTokens,
  routeCasingPaint,
  routeCoolPaint,
  routeFastPaint,
  routeSunnyPaint,
} from "./style";
import { useMapLayer } from "./useMapLayer";

const EMPTY: FeatureCollection = { type: "FeatureCollection", features: [] };
const ROUND = { "line-cap": "round", "line-join": "round" };
const PANEL_SPACE = 380 + 2 * 16 + 40; // panel width, its margins, and air

type Props = {
  route: RouteResponse | null;
  theme: "light" | "dark";
  /** Start and destination: the map fits the routes once for each new pair. */
  fitKey: string;
};

/** Fastest (orange) and cool & safe route (blue) with its sunny parts (yellow, dashed). */
export function Routes({ route, theme, fitKey }: Props) {
  const map = useMap();
  const colors = useMemo(
    () => readTokens(theme, ["route-fast", "route-cool", "sun", "surface"]),
    [theme],
  );

  useGeoJsonSource("route-fast", route?.fastest.geojson ?? EMPTY);
  useGeoJsonSource("route-cool", route?.cool_safe.geojson ?? EMPTY);
  useGeoJsonSource(
    "route-sunny",
    route ? highlighted(route.cool_safe.geojson, route.season) : EMPTY,
  );
  useMapLayer(
    {
      id: "route-fast-casing",
      type: "line",
      source: "route-fast",
      paint: routeCasingPaint(colors.surface, 4, FAST_OFFSET),
      layout: ROUND,
    },
    true,
  );
  useMapLayer(
    {
      id: "route-fast",
      type: "line",
      source: "route-fast",
      paint: routeFastPaint(colors),
      layout: ROUND,
    },
    true,
  );
  useMapLayer(
    {
      id: "route-cool-casing",
      type: "line",
      source: "route-cool",
      paint: routeCasingPaint(colors.surface, 5.5),
      layout: ROUND,
    },
    true,
  );
  useMapLayer(
    {
      id: "route-cool",
      type: "line",
      source: "route-cool",
      paint: routeCoolPaint(colors),
      layout: ROUND,
    },
    true,
  );
  useMapLayer(
    {
      id: "route-sunny",
      type: "line",
      source: "route-sunny",
      paint: routeSunnyPaint(colors),
    },
    true,
  );

  // Fit both routes once per new start and destination (not on a new time or mode)
  const fitted = useRef("");
  useEffect(() => {
    if (!map || !route || fitted.current === fitKey) return;
    const b = routeBounds(route);
    if (!b) return;
    fitted.current = fitKey;
    const left = window.innerWidth > 600 ? PANEL_SPACE : 40;
    map.fitBounds(b, {
      padding: { top: 80, bottom: 80, left, right: 80 },
      maxZoom: 17,
      duration: 800,
    });
  }, [map, route, fitKey]);

  return null;
}
