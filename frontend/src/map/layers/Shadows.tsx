import { useMemo } from "react";
import { useTileLayer } from "../useTileLayer";
import { readDataColors, shadowsPaint } from "./style";
import { useMapLayer } from "./useMapLayer";

type Props = {
  visible: boolean;
  theme: "light" | "dark";
  time: string; // local "YYYY-MM-DDTHH:MM"
};

/** Shadows at `time` from /api/shadows, from zoom 15; a new time reloads only this layer. */
export function Shadows({ visible, theme, time }: Props) {
  useTileLayer("shadows", { sourceId: "shadows", minZoom: 15, max: 40, time });
  const paint = useMemo(() => shadowsPaint(readDataColors(theme)), [theme]);
  useMapLayer(
    { id: "shadows", type: "fill", source: "shadows", paint },
    visible,
  );
  return null;
}
