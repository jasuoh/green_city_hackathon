import { useEffect, useId, useRef } from "react";
import { useApp } from "../app/state";
import { t } from "../i18n";
import { clockText, slotIndex, timeSlots } from "./timeSlots";

const SLOTS = timeSlots();
const ROUTE_DELAY = 300; // ms after the slider is released, so quick steps ask for one route

/**
 * Date and time of the trip. Dragging the slider moves the shadows at once (previewTime); the
 * route follows 300 ms after release (commitTime), on the native `change` event (React's
 * onChange fires on every step).
 */
export function TimeControl() {
  const { state, dispatch } = useApp();
  const lang = state.language;
  const slider = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    const input = slider.current;
    if (!input) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const release = () => {
      clearTimeout(timer);
      const time = SLOTS[Number(input.value)];
      timer = setTimeout(
        () => dispatch({ type: "commitTime", time }),
        ROUTE_DELAY,
      );
    };
    input.addEventListener("change", release);
    return () => {
      input.removeEventListener("change", release);
      clearTimeout(timer);
    };
  }, [dispatch]);

  return (
    <div className="time-control">
      <label className="field">
        {t(lang, "dateLabel")}
        <input
          type="date"
          value={state.date}
          required
          onChange={(e) => {
            if (e.target.value)
              dispatch({ type: "setDate", date: e.target.value });
          }}
        />
      </label>
      <div className="field">
        <label htmlFor={`${id}-slider`} className="time-row">
          {t(lang, "timeLabel")}
          {/* the slider's aria-valuetext already says the time */}
          <output className="num" aria-hidden="true">
            {clockText(state.time, lang)}
          </output>
        </label>
        <input
          ref={slider}
          id={`${id}-slider`}
          type="range"
          min={0}
          max={SLOTS.length - 1}
          step={1}
          value={slotIndex(state.time)}
          aria-valuetext={clockText(state.time, lang)}
          aria-describedby={`${id}-hint`}
          onChange={(e) =>
            dispatch({
              type: "previewTime",
              time: SLOTS[Number(e.target.value)],
            })
          }
        />
        <div className="time-ends num" aria-hidden="true">
          <span>{clockText(SLOTS[0], lang)}</span>
          <span>{clockText(SLOTS.at(-1) as string, lang)}</span>
        </div>
        <p id={`${id}-hint`} className="hint">
          {t(lang, "timeHint")}
        </p>
      </div>
    </div>
  );
}
