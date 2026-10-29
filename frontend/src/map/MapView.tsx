import {
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { Language } from "../api/types";
import {
  localizeMapControls,
  mapControlLocale,
  ViewToggleControl,
} from "./controls";
import { baseStyle, brightnessMax, START_VIEW } from "./style";
import { MapContext } from "./useMap";
import "./controls.css";

// maplibre-gl 6 looks for its worker next to its own module, which Vite's dependency
// pre-bundling moves away ("Worker failed to load"); serve the self-contained worker as an asset.
setWorkerUrl(workerUrl);

type Props = {
  theme: "light" | "dark";
  language: Language;
  children?: ReactNode;
};

/** The full-size map; children (layers) render once the style has loaded. */
export function MapView({ theme, language, children }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const initialTheme = useRef(theme);
  const initialLocale = useRef(mapControlLocale(language));
  const initialLanguage = useRef(language);
  const viewToggle = useRef<ViewToggleControl | null>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);

  useEffect(() => {
    const m = new MapLibreMap({
      container: container.current!,
      style: baseStyle(initialTheme.current),
      ...START_VIEW,
      maxPitch: 70,
      attributionControl: { compact: true },
      locale: initialLocale.current,
    });
    m.addControl(new NavigationControl({ visualizePitch: true }), "top-right");
    viewToggle.current = new ViewToggleControl(initialLanguage.current);
    m.addControl(viewToggle.current, "top-right");
    // Layers and moveend handlers only after load (the prototype crashed before #15)
    m.on("load", () => setMap(m));
    return () => {
      setMap(null);
      m.remove();
    };
  }, []);

  useEffect(() => {
    map?.setPaintProperty("osm", "raster-brightness-max", brightnessMax(theme));
  }, [map, theme]);

  // MapLibre labels its controls at once (constructor, addControl), so the language is enough
  useEffect(() => {
    if (container.current) localizeMapControls(container.current, language);
    viewToggle.current?.setLanguage(language);
  }, [language]);

  useEffect(() => {
    if (!map) return;
    const root = map.getContainer().parentElement;
    const attribution = map
      .getContainer()
      .querySelector(".maplibregl-ctrl-attrib");
    if (!root || !attribution) return;
    // Expanded attribution wraps on narrow screens; reserve its actual height.
    const measure = () =>
      root.style.setProperty(
        "--map-attribution-height",
        `${attribution.getBoundingClientRect().height}px`,
      );
    const observer = new ResizeObserver(measure);
    observer.observe(attribution);
    measure();
    return () => {
      observer.disconnect();
      root.style.removeProperty("--map-attribution-height");
    };
  }, [map]);

  return (
    <>
      <div
        ref={container}
        className="route-map"
        style={{ position: "absolute", inset: 0, background: "var(--ground)" }}
      />
      <MapContext.Provider value={map}>{map && children}</MapContext.Provider>
    </>
  );
}
