import type { Language } from "../api/types";
import { t } from "../i18n";

const CONTROLS = [
  [".maplibregl-ctrl-zoom-in", "NavigationControl.ZoomIn", "mapZoomIn"],
  [".maplibregl-ctrl-zoom-out", "NavigationControl.ZoomOut", "mapZoomOut"],
  [
    ".maplibregl-ctrl-compass",
    "NavigationControl.ResetBearing",
    "mapResetBearing",
  ],
  [
    ".maplibregl-ctrl-attrib-button",
    "AttributionControl.ToggleAttribution",
    "mapToggleAttribution",
  ],
  [".maplibregl-canvas", "Map.Title", "mapLabel"],
] as const;

export function mapControlLocale(language: Language): Record<string, string> {
  return Object.fromEntries(
    CONTROLS.map(([, key, message]) => [key, t(language, message)]),
  );
}

/** Update only labels: changing language must not recreate the map or its camera. */
export function localizeMapControls(container: ParentNode, language: Language) {
  for (const [selector, , message] of CONTROLS) {
    const element = container.querySelector(selector);
    const label = t(language, message);
    element?.setAttribute("aria-label", label);
    element?.setAttribute("title", label);
  }
}
