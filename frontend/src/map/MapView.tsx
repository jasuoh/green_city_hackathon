import {
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { baseStyle, brightnessMax, START_VIEW } from "./style";
import { MapContext } from "./useMap";

// maplibre-gl 6 looks for its worker next to its own module, which Vite's dependency
// pre-bundling moves away ("Worker failed to load"); serve the self-contained worker as an asset.
setWorkerUrl(workerUrl);

type Props = { theme: "light" | "dark"; children?: ReactNode };

/** The full-size map; children (layers) render once the style has loaded. */
export function MapView({ theme, children }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const initialTheme = useRef(theme);
  const [map, setMap] = useState<MapLibreMap | null>(null);

  useEffect(() => {
    const m = new MapLibreMap({
      container: container.current!,
      style: baseStyle(initialTheme.current),
      ...START_VIEW,
      maxPitch: 70,
      attributionControl: { compact: true },
    });
    m.addControl(new NavigationControl({ visualizePitch: true }), "top-right");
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

  return (
    <>
      <div
        ref={container}
        style={{ position: "absolute", inset: 0, background: "var(--ground)" }}
      />
      <MapContext.Provider value={map}>{map && children}</MapContext.Provider>
    </>
  );
}
