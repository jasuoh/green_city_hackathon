import type { ImageSource } from "maplibre-gl";
import { useEffect, useMemo } from "react";
import type { Radar } from "../../api/types";
import { berlinToUtc } from "../../app/sun";
import { frameIndex } from "../../rain/rainMath";
import { useMap } from "../useMap";
import { readTokens } from "./style";
import { useMapLayer } from "./useMapLayer";

type Props = {
  visible: boolean;
  theme: "light" | "dark";
  time: string; // local "YYYY-MM-DDTHH:MM" the slider shows
  radar: Radar | null;
};

const FULL = 8; // mm/h drawn at full strength: heavy rain
const LIGHT = 0.2; // mm/h: less is left out
const EMPTY_PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

/** The radar frame as an image: one pixel per grid cell in the rain colour, stronger with more rain. */
function drawFrame(mm: number[][], color: string): string {
  const rows = mm.length;
  const cols = mm[0]?.length ?? 0;
  const canvas = document.createElement("canvas");
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext("2d");
  if (!ctx || !rows || !cols) return EMPTY_PIXEL;
  ctx.fillStyle = color;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (mm[r][c] < LIGHT) continue;
      ctx.globalAlpha = 0.25 + 0.75 * Math.min(1, mm[r][c] / FULL);
      ctx.fillRect(c, r, 1, 1);
    }
  return canvas.toDataURL();
}

/**
 * The rain radar (#82) at the slider's time, as long as that is in the radar's two hours; the
 * frames move with the slider and the play button.
 */
export function Rain({ visible, theme, time, radar }: Props) {
  const map = useMap();
  const color = useMemo(() => readTokens(theme, ["rain"]).rain, [theme]);
  const frame = radar ? frameIndex(radar, berlinToUtc(time)) : -1;
  const url = useMemo(
    () =>
      radar && frame >= 0
        ? drawFrame(radar.frames[frame].mm_h, color)
        : EMPTY_PIXEL,
    [radar, frame, color],
  );
  const coordinates = radar?.corners;

  useEffect(() => {
    if (!map || !coordinates) return;
    const coords = coordinates as [
      [number, number],
      [number, number],
      [number, number],
      [number, number],
    ];
    const source = map.getSource<ImageSource>("rain");
    if (source) source.updateImage({ url, coordinates: coords });
    else map.addSource("rain", { type: "image", url, coordinates: coords });
  }, [map, url, coordinates]);

  const paint = useMemo(
    () => ({ "raster-opacity": 0.8, "raster-resampling": "linear" }),
    [],
  );
  // the layer needs its source: only once the radar is there
  return coordinates ? (
    <RainLayer visible={visible && frame >= 0} paint={paint} />
  ) : null;
}

function RainLayer({
  visible,
  paint,
}: {
  visible: boolean;
  paint: Record<string, unknown>;
}) {
  useMapLayer({ id: "rain", type: "raster", source: "rain", paint }, visible);
  return null;
}
