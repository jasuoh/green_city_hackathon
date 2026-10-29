import { Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { fetchPlaces } from "../api/client";
import type { Language, NamedPlace } from "../api/types";
import { useApp } from "../app/state";
import { t } from "../i18n";
import {
  catalogPlace,
  hiddenLabels,
  labelledPlaces,
  pickActions,
} from "../planner/places";
import { useMap } from "./useMap";
import "./placeLabels.css";

const LABEL_GAP = 4; // px between two shown labels

/**
 * Names of the important places (/api/places) on the map from zoom 14. HTML markers, because the
 * raster base style has no font glyphs for map text. Each name is a button: a tap makes the place
 * start or destination, by the rule of a map tap (#114); not while navigating.
 */
export function PlaceLabels({
  language,
  disabled = false,
}: {
  language: Language;
  disabled?: boolean;
}) {
  const map = useMap();
  const { state, dispatch } = useApp();
  // the latest state for the buttons' clicks, without making the markers again on every change
  const latest = useRef({ state, disabled });
  useEffect(() => {
    latest.current = { state, disabled };
  });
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
    const byId = new Map(places.map((p) => [p.id, p]));
    const markers = labelledPlaces(places, language, zoom).map((p) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "place-label";
      el.textContent = p.text;
      el.title = t(language, "placeLabelPick");
      el.addEventListener("click", (e) => {
        e.stopPropagation(); // not also a tap on the map below
        const { state: now, disabled: off } = latest.current;
        const named = byId.get(p.id);
        if (off || !named) return;
        for (const action of pickActions(now, catalogPlace(named, language)))
          dispatch(action);
      });
      return new Marker({ element: el, anchor: "center" })
        .setLngLat([p.lon, p.lat])
        .addTo(map);
    });
    // HTML markers have no collision handling: hide the later of two that would overlap
    const declutter = () => {
      const els = markers.map((m) => m.getElement());
      els.forEach((el) => (el.style.visibility = ""));
      const hidden = hiddenLabels(
        els.map((el) => el.getBoundingClientRect()),
        LABEL_GAP,
      );
      els.forEach((el, i) => {
        if (hidden[i]) el.style.visibility = "hidden";
      });
    };
    declutter();
    map.on("moveend", declutter);
    return () => {
      map.off("moveend", declutter);
      markers.forEach((m) => m.remove());
    };
  }, [map, places, language, zoom, dispatch]);

  return null;
}
