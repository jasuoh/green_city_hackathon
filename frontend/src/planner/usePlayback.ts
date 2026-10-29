import { useCallback, useEffect } from "react";
import { useApp } from "../app/state";
import { berlinDate } from "../rain/rainText";
import { playsRain, playStart, playStep } from "./playback";
import { slotIndex, timeSlots } from "./timeSlots";

const SLOTS = timeSlots();
const LAST = SLOTS.length - 1;
export const STEP_MS = 500; // a whole day in about 30 seconds

export const reducedMotion = () =>
  globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Plays the day on the time slider: every STEP_MS the next slot is previewed (shadows only); when
 * play stops, at the evening or on pause, the route is asked for once. With reduced motion a press
 * moves one slot instead of running. With the rain layer on today, it plays the radar frames
 * instead (now to two hours ahead), the slider and the route stay where they are.
 */
export function usePlayback() {
  const { state, dispatch } = useApp();
  const { playing, time, rainFrame, radar } = state;
  const frames = radar?.frames.length ?? 0;
  const rain = playing && rainFrame !== null; // playing the radar, not the day
  // the radar's day (its first frame is now): no clock read during render
  const radarDay = radar?.frames.length
    ? berlinDate(Date.parse(radar.frames[0].time))
    : "";
  const rainMode = playsRain(state, radarDay);

  useEffect(() => {
    if (!rain) return;
    const timer = setInterval(() => {
      const { index, done } = playStep(rainFrame, frames - 1);
      dispatch({ type: "setRainFrame", frame: index });
      if (done) dispatch({ type: "setPlaying", playing: false });
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [rain, rainFrame, frames, dispatch]);

  useEffect(() => {
    if (!playing || rain) return;
    const timer = setInterval(() => {
      const { index, done } = playStep(slotIndex(time), LAST);
      dispatch({ type: "previewTime", time: SLOTS[index] });
      if (done) {
        dispatch({ type: "setPlaying", playing: false });
        dispatch({ type: "commitTime", time: SLOTS[index] });
      }
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, rain, time, dispatch]);

  /** Stops play and asks for the route at the time shown (no request if it is the same). */
  const stop = useCallback(() => {
    if (!playing) return;
    dispatch({ type: "setPlaying", playing: false });
    if (!rain) dispatch({ type: "commitTime", time });
  }, [playing, rain, time, dispatch]);

  const toggle = useCallback(() => {
    if (playing) return stop();
    if (rainMode) {
      const last = frames - 1;
      const at = rainFrame ?? -1;
      if (reducedMotion()) {
        // one frame per press; from the last back to now
        const index = at >= last ? 0 : at + 1;
        return dispatch({ type: "setRainFrame", frame: index });
      }
      dispatch({
        type: "setRainFrame",
        frame: at < 0 ? 0 : playStart(at, last),
      });
      return dispatch({ type: "setPlaying", playing: true });
    }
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
  }, [playing, time, dispatch, stop, rainMode, frames, rainFrame]);

  // while playing, what plays; else what a press would start
  return { playing, rain: playing ? rain : rainMode, toggle, stop };
}
