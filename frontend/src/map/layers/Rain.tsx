import type { ImageSource } from "maplibre-gl";
import { useEffect, useMemo } from "react";
import type { Language, Radar } from "../../api/types";
import { berlinToUtc } from "../../app/sun";
import { t } from "../../i18n";
import { clockText } from "../../planner/timeSlots";
import { frameIndex } from "../../rain/rainMath";
import { berlinClock } from "../../rain/rainText";
import { useMap } from "../useMap";
import { readTokens } from "./style";
import { useMapLayer } from "./useMapLayer";
import "./rain.css";

type Props = {
  visible: boolean;
  theme: "light" | "dark";
  time: string; // local "YYYY-MM-DDTHH:MM" the slider shows
  radar: Radar | null;
  language: Language;
};

const FULL = 8; // mm/h drawn at full strength: heavy rain
const LIGHT = 0.2; // mm/h: less is left out
const SCALE = 8; // px per grid cell in the image: room for the soft edges
const SOFT = 6; // px of blur, so the 1 km cells read as rain clouds, not squares
const EMPTY_PIXEL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

/**
 * The radar frame as an image: each grid cell in the rain colour, stronger with more rain,
 * blurred into soft-edged clouds (browsers without canvas filters draw the plain cells).
 */
function drawFrame(mm: number[][], color: string): string {
  const rows = mm.length;
  const cols = mm[0]?.length ?? 0;
  const canvas = document.createElement("canvas");
  canvas.width = cols * SCALE;
  canvas.height = rows * SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx || !rows || !cols) return EMPTY_PIXEL;
  ctx.filter = `blur(${SOFT}px)`;
  ctx.fillStyle = color;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (mm[r][c] < LIGHT) continue;
      ctx.globalAlpha = 0.25 + 0.75 * Math.min(1, mm[r][c] / FULL);
      ctx.fillRect(c * SCALE, r * SCALE, SCALE, SCALE);
    }
  return canvas.toDataURL();
}

/**
 * The rain radar (#82) at the slider's time, as long as that is in the radar's two hours; the
 * frames move with the slider and the play button.
 */
export function Rain({ visible, theme, time, radar, language }: Props) {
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
  if (!radar || !coordinates) return null;
  const shown = visible && frame >= 0;
  return (
    <>
      <RainLayer visible={shown} paint={paint} />
      {shown && (
        <p className="rain-stamp">
          {`${t(language, "rainLayer")} ${clockText(
            berlinClock(Date.parse(radar.frames[frame].time)),
            language,
          )}`}
          {radar.demo && ` · ${t(language, "rainDemo")}`}
        </p>
      )}
    </>
  );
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
