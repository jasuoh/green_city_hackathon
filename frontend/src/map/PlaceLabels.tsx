import { Marker } from "maplibre-gl";
import { useEffect, useState } from "react";
import { fetchPlaces } from "../api/client";
import type { Language, NamedPlace } from "../api/types";
import { labelledPlaces } from "../planner/places";
import { useMap } from "./useMap";
import "./placeLabels.css";

/**
 * Names of the important places (/api/places) on the map from zoom 14. HTML markers, because the
 * raster base style has no font glyphs for map text; they ignore the pointer, so clicks reach the map.
 */
export function PlaceLabels({ language }: { language: Language }) {
  const map = useMap();
  const [places, setPlaces] = useState<NamedPlace[]>([]);
  const [zoom, setZoom] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    // without the places the map works as before
    fetchPlaces(controller.signal).then(setPlaces, () => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!map) return;
    const onZoom = () => setZoom(map.getZoom());
    onZoom();
    map.on("zoomend", onZoom);
    return () => {
      map.off("zoomend", onZoom);
    };
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const markers = labelledPlaces(places, language, zoom).map((p) => {
      const el = document.createElement("div");
      el.className = "place-label";
      el.textContent = p.text;
      return new Marker({ element: el, anchor: "center" })
        .setLngLat([p.lon, p.lat])
        .addTo(map);
    });
    return () => markers.forEach((m) => m.remove());
  }, [map, places, language, zoom]);

  return null;
}
