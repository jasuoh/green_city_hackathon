import { useCallback, useEffect } from "react";
import { useApp } from "../app/state";
import { playStart, playStep } from "./playback";
import { slotIndex, timeSlots } from "./timeSlots";

const SLOTS = timeSlots();
const LAST = SLOTS.length - 1;
export const STEP_MS = 500; // a whole day in about 30 seconds

const reducedMotion = () =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Plays the day on the time slider: every STEP_MS the next slot is previewed (shadows only); when
 * play stops, at the evening or on pause, the route is asked for once. With reduced motion a press
 * moves one slot instead of running.
 */
export function usePlayback() {
  const { state, dispatch } = useApp();
  const { playing, time } = state;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const { index, done } = playStep(slotIndex(time), LAST);
      dispatch({ type: "previewTime", time: SLOTS[index] });
      if (done) {
        dispatch({ type: "setPlaying", playing: false });
        dispatch({ type: "commitTime", time: SLOTS[index] });
      }
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, time, dispatch]);

  /** Stops play and asks for the route at the time shown (no request if it is the same). */
  const stop = useCallback(() => {
    if (!playing) return;
    dispatch({ type: "setPlaying", playing: false });
    dispatch({ type: "commitTime", time });
  }, [playing, time, dispatch]);

  const toggle = useCallback(() => {
    if (playing) return stop();
    const at = slotIndex(time);
    if (reducedMotion()) {
      // one slot per press; from the evening back to the morning
      const index = at >= LAST ? 0 : playStep(at, LAST).index;
      dispatch({ type: "setTime", time: SLOTS[index] });
      return;
    }
    const from = playStart(at, LAST);
    dispatch({ type: "previewTime", time: SLOTS[from] });
    dispatch({ type: "setPlaying", playing: true });
  }, [playing, time, dispatch, stop]);

  return { playing, toggle, stop };
}
