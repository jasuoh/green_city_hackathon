import { LngLatBounds, Marker } from "maplibre-gl";
import { useEffect, useRef } from "react";
import type { Place } from "../api/types";
import { useApp } from "../app/state";
import { t } from "../i18n";
import { readTokens } from "../map/layers/style";
import { useMap } from "../map/useMap";
import { clickTarget } from "./places";

const PANEL_SPACE = 380 + 2 * 16 + 40; // panel width, its margins, and air

type Theme = "light" | "dark";

function useMarker(
  place: Place | null,
  token: "accent" | "ink",
  theme: Theme,
  label: string,
) {
  const map = useMap();
  const marker = useRef<Marker | null>(null);
  useEffect(() => {
    if (!map || !place) return;
    const color = readTokens(theme, [token])[token];
    const m = new Marker({ color })
      .setLngLat([place.lon, place.lat])
      .addTo(map);
    marker.current = m;
    return () => {
      m.remove();
      marker.current = null;
    };
  }, [map, place, token, theme]);
  // MapLibre names every marker "Map marker" in the map's first language: say which one it is
  useEffect(() => {
    const element = marker.current?.getElement();
    element?.setAttribute("aria-label", label);
    element?.setAttribute("title", label);
  }, [map, place, theme, label]);
}

/** Map clicks set start, then destination; markers show both; the map shows what was chosen. */
export function MapClick({
  theme,
  disabled = false,
}: {
  theme: Theme;
  disabled?: boolean; // while navigating, a tap must not move start or destination
}) {
  const map = useMap();
  const { state, dispatch } = useApp();
  const { start, end } = state;

  useEffect(() => {
    if (!map) return;
    const onClick = (e: { lngLat: { lng: number; lat: number } }) => {
      if (disabled) return;
      const target = clickTarget(state);
      if (target === "setStart" && state.end)
        dispatch({ type: "setEnd", place: null });
      dispatch({
        type: target,
        // no label: shown as "Punkt auf der Karte" / "Point on the map" (placeText)
        place: {
          label: "",
          lon: e.lngLat.lng,
          lat: e.lngLat.lat,
        },
      });
    };
    map.on("click", onClick);
    return () => {
      map.off("click", onClick);
    };
  }, [map, state, dispatch, disabled]);

  useMarker(start, "accent", theme, t(state.language, "startLabel"));
  useMarker(end, "ink", theme, t(state.language, "endLabel"));

  // Show the chosen points, keeping them clear of the panel (wide screens)
  useEffect(() => {
    if (!map || (!start && !end)) return;
    const left = window.innerWidth > 600 ? PANEL_SPACE : 40;
    if (start && end) {
      const bounds = new LngLatBounds()
        .extend([start.lon, start.lat])
        .extend([end.lon, end.lat]);
      map.fitBounds(bounds, {
        padding: { top: 80, bottom: 80, left, right: 80 },
        maxZoom: 16,
        duration: 600,
      });
    } else {
      const p = (start ?? end)!;
      if (!map.getBounds().contains([p.lon, p.lat]))
        map.easeTo({ center: [p.lon, p.lat], duration: 600 });
    }
  }, [map, start, end]);

  return null;
}
