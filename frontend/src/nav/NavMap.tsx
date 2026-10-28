import { Marker } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { useMap } from "../map/useMap";
import type { NavView } from "./useNavigation";

const PANEL_SPACE = 380 + 2 * 16 + 40; // panel width, its margins, and air (as MapClick)
const SHEET_SPACE = 240; // the bottom sheet on phones, until NavPanel has measured it
const NO_PADDING = { top: 0, right: 0, bottom: 0, left: 0 };

/** The bottom sheet's height as NavPanel measured it (--nav-sheet). */
function sheetSpace(): number {
  const css = getComputedStyle(document.documentElement);
  return parseFloat(css.getPropertyValue("--nav-sheet")) || SHEET_SPACE;
}

type Props = {
  view: NavView | null;
  onDrag: () => void; // the user moved the map: stop following
};

/** The position dot, and the camera following it tilted in the direction of travel. */
export function NavMap({ view, onDrag }: Props) {
  const map = useMap();
  const marker = useRef<Marker | null>(null);
  const wasActive = useRef(false);
  const active = view !== null;
  const pos = view?.pos;
  const heading = view?.heading;
  const follow = view?.follow ?? false;

  useEffect(() => {
    if (!map || !pos) return;
    if (!marker.current) {
      const element = document.createElement("div");
      element.className = "nav-me";
      marker.current = new Marker({ element }).setLngLat(pos).addTo(map);
    }
    marker.current.setLngLat(pos);
  }, [map, pos]);

  // Navigation ended: the padding easeTo kept would add to every later fitBounds, and north up
  useEffect(() => {
    if (active) {
      wasActive.current = true;
      return;
    }
    marker.current?.remove();
    marker.current = null;
    if (!map || !wasActive.current) return;
    wasActive.current = false;
    map.easeTo({ padding: NO_PADDING, bearing: 0, duration: 600 });
  }, [map, active]);
  useEffect(
    () => () => {
      marker.current?.remove();
    },
    [],
  );

  useEffect(() => {
    if (!map || !pos || !follow) return;
    const wide = window.innerWidth > 600;
    map.easeTo({
      center: pos,
      bearing: heading,
      zoom: 17.5,
      pitch: 55,
      duration: 900,
      // keep the dot in the free part of the map, beside the panel or above the sheet
      padding: wide
        ? { left: PANEL_SPACE, top: 0, right: 0, bottom: 0 }
        : { left: 0, top: 0, right: 0, bottom: sheetSpace() },
    });
  }, [map, pos, heading, follow]);

  useEffect(() => {
    if (!map || !active) return;
    map.on("dragstart", onDrag);
    return () => {
      map.off("dragstart", onDrag);
    };
  }, [map, active, onDrag]);

  return null;
}
