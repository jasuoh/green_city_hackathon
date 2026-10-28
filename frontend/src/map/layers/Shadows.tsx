import { useMemo } from "react";
import { neighbourSlots } from "../../planner/timeSlots";
import { useTileLayer } from "../useTileLayer";
import { readDataColors, shadowsPaint } from "./style";
import { useMapLayer } from "./useMapLayer";

type Props = {
  visible: boolean;
  theme: "light" | "dark";
  time: string; // local "YYYY-MM-DDTHH:MM"
};

/**
 * Shadows at `time` from /api/shadows, from zoom 15; a new time reloads only this layer. The
 * tiles of the slider's neighbouring times are fetched next, so a step of the slider is instant.
 */
export function Shadows({ visible, theme, time }: Props) {
  const prefetch = useMemo(() => {
    const [date, clock] = time.split("T");
    return neighbourSlots(clock).map((slot) => `${date}T${slot}`);
  }, [time]);
  useTileLayer("shadows", {
    sourceId: "shadows",
    minZoom: 15,
    max: 40,
    time,
    prefetch: visible ? prefetch : undefined, // no extra requests for a hidden layer
  });
  const paint = useMemo(() => shadowsPaint(readDataColors(theme)), [theme]);
  useMapLayer(
    { id: "shadows", type: "fill", source: "shadows", paint },
    visible,
  );
  return null;
}
