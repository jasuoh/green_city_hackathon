import { type MapLayerMouseEvent, Popup } from "maplibre-gl";
import { useEffect, useMemo } from "react";
import type { Language } from "../../api/types";
import { useMap } from "../useMap";
import { useTileLayer } from "../useTileLayer";
import { airText } from "./airText";
import { airPaint } from "./style";
import { useMapLayer } from "./useMapLayer";
import "./air.css";

type Props = { visible: boolean; language: Language };

/**
 * Fine dust (PM2.5) measured by the ATRAI sensor bikes, from /api/air, from zoom 15. Hovering a
 * street shows its value; a click stays free for choosing start and destination.
 */
export function Air({ visible, language }: Props) {
  const map = useMap();
  useTileLayer("air", { sourceId: "air", minZoom: 15, max: 100 });
  const paint = useMemo(() => airPaint(), []);
  useMapLayer({ id: "air", type: "line", source: "air", paint }, visible);

  useEffect(() => {
    if (!map) return;
    const popup = new Popup({
      className: "air-popup",
      closeButton: false,
      closeOnClick: false,
      offset: 12, // keep the street under the cursor visible
    });
    const onMove = (e: MapLayerMouseEvent) => {
      const pm25 = Number(e.features?.[0]?.properties?.pm25);
      if (!Number.isFinite(pm25)) return;
      // setText: the value comes from the API and is never parsed as HTML
      popup.setLngLat(e.lngLat).setText(airText(pm25, language)).addTo(map);
    };
    const onLeave = () => popup.remove();
    map.on("mousemove", "air", onMove);
    map.on("mouseleave", "air", onLeave);
    return () => {
      map.off("mousemove", "air", onMove);
      map.off("mouseleave", "air", onLeave);
      popup.remove();
    };
  }, [map, language]);

  return null;
}
