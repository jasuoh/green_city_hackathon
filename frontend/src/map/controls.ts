import type { IControl, Map as MapLibreMap } from "maplibre-gl";
import type { Language } from "../api/types";
import { t } from "../i18n";
import { reducedMotion } from "../planner/usePlayback";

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

const TILTED = 10; // degrees: more than this counts as 3D
const PITCH_3D = 55; // as the start view and the play button
const ZOOM_3D = 16; // buildings and trees show from 15; come this close when further out

export const is3d = (pitch: number) => pitch > TILTED;

/** Where the 2D/3D button takes the camera from `pitch` and `zoom`; the bearing stays. */
export function toggledView(
  pitch: number,
  zoom: number,
): { pitch: number; zoom?: number } {
  if (is3d(pitch)) return { pitch: 0 };
  return zoom < 15 ? { pitch: PITCH_3D, zoom: ZOOM_3D } : { pitch: PITCH_3D };
}

/**
 * The button shows and names the view it switches to ("2D" / "2D-Ansicht" while tilted), so its
 * name always contains its text (WCAG 2.5.3: "click 2D" works with voice control).
 */
export function viewToggle(in3d: boolean, lang: Language) {
  return in3d
    ? { text: "2D", name: t(lang, "map2dView") }
    : { text: "3D", name: t(lang, "map3dView") };
}

/**
 * One button below the zoom buttons that tilts the map into 3D (buildings, trees) and back, as
 * the prototype's "2D / 3D" button; tilting by hand changes its label too.
 */
export class ViewToggleControl implements IControl {
  private map?: MapLibreMap;
  private container = document.createElement("div");
  private button = document.createElement("button");
  private language: Language;

  constructor(language: Language) {
    this.language = language;
    this.container.className = "maplibregl-ctrl maplibregl-ctrl-group";
    this.button.type = "button";
    this.button.className = "view-toggle";
    this.button.addEventListener("click", this.toggle);
    this.container.append(this.button);
  }

  onAdd(map: MapLibreMap) {
    this.map = map;
    map.on("pitchend", this.update);
    this.update();
    return this.container;
  }

  onRemove() {
    this.map?.off("pitchend", this.update);
    this.container.remove();
    this.map = undefined;
  }

  setLanguage(language: Language) {
    this.language = language;
    this.update();
  }

  private toggle = () => {
    const map = this.map;
    if (!map) return;
    const view = toggledView(map.getPitch(), map.getZoom());
    if (reducedMotion()) map.jumpTo(view);
    else map.easeTo({ ...view, duration: 800 });
  };

  private update = () => {
    const { text, name } = viewToggle(
      is3d(this.map?.getPitch() ?? 0),
      this.language,
    );
    this.button.textContent = text;
    this.button.setAttribute("aria-label", name);
    this.button.title = name;
  };
}
