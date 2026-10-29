import { useEffect, useMemo } from "react";
import { aheadSlots } from "../../planner/playback";
import { neighbourSlots, slotIndex, timeSlots } from "../../planner/timeSlots";
import { useMap } from "../useMap";
import { useTileLayer } from "../useTileLayer";
import { readDataColors, shadowsPaint } from "./style";
import { useMapLayer } from "./useMapLayer";

type Props = {
  visible: boolean;
  theme: "light" | "dark";
  time: string; // local "YYYY-MM-DDTHH:MM"
  playing?: boolean; // the day is playing: load the next slots ahead, not the one before
};

const SLOTS = timeSlots();
const AHEAD = 3;
const MIN_ZOOM = 15; // shadows load from here
const PLAY_VIEW = { zoom: 16, pitch: 55 }; // close enough to see them move between the buildings

/**
 * Shadows at `time` from /api/shadows, from zoom 15; a new time reloads only this layer. The
 * tiles of the slider's neighbouring times are fetched next, so a step of the slider is instant;
 * while the day plays, the next three slots instead.
 */
export function Shadows({ visible, theme, time, playing = false }: Props) {
  const prefetch = useMemo(() => {
    const [date, clock] = time.split("T");
    const slots = playing
      ? aheadSlots(SLOTS, slotIndex(clock), AHEAD)
      : neighbourSlots(clock);
    return slots.map((slot) => `${date}T${slot}`);
  }, [time, playing]);
  // Play the day further out than the shadows load: come closer first, so the play shows something
  const map = useMap();
  useEffect(() => {
    if (playing && visible && map && map.getZoom() < MIN_ZOOM)
      map.easeTo({ ...PLAY_VIEW, duration: 1200 });
  }, [playing, visible, map]);
  useTileLayer("shadows", {
    sourceId: "shadows",
    minZoom: MIN_ZOOM,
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
