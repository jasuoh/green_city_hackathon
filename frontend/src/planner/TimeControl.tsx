import { useEffect, useId, useRef } from "react";
import { useApp } from "../app/state";
import { t } from "../i18n";
import {
  clockText,
  dateLimits,
  dateText,
  slotIndex,
  timeSlots,
  today,
} from "./timeSlots";
import { usePlayback } from "./usePlayback";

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
  const play = usePlayback();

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
      <div className="time-row">
        <label htmlFor={`${id}-slider`}>
          {t(lang, "timeLabel")}{" "}
          {/* the slider's aria-valuetext already says the time */}
          <output className="num" aria-hidden="true">
            {clockText(state.time, lang)}
          </output>
        </label>
        {/* the native field shows the browser's date format: our text underneath, the invisible
            native field on top still takes clicks, keys and the phone's picker */}
        <label className="date">
          <span className="visually-hidden">{t(lang, "dateLabel")}</span>
          <span className="date-text num" aria-hidden="true">
            {dateText(state.date, lang)}
          </span>
          <input
            type="date"
            lang={lang}
            value={state.date}
            {...dateLimits(today())}
            required
            onClick={(e) => {
              try {
                e.currentTarget.showPicker?.();
              } catch {
                // e.g. in a cross-origin frame: the native field opens it itself
              }
            }}
            onChange={(e) => {
              if (e.target.value)
                dispatch({ type: "setDate", date: e.target.value });
            }}
          />
        </label>
      </div>
      <div className="field slider-row">
        <button
          type="button"
          className="play-button"
          aria-pressed={play.playing}
          // one name with aria-pressed: "Tag abspielen, pressed" while it runs (the rain radar
          // plays instead when its layer is on today)
          aria-label={t(lang, play.rain ? "playRain" : "playDay")}
          title={t(
            lang,
            play.playing ? "pauseDay" : play.rain ? "playRain" : "playDay",
          )}
          onClick={play.toggle}
        >
          <svg viewBox="0 0 16 16" aria-hidden="true">
            {play.playing ? (
              <path d="M4 3h3v10H4zM9 3h3v10H9z" />
            ) : (
              <path d="M4 2.5v11l9-5.5z" />
            )}
          </svg>
        </button>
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
          onPointerDown={play.stop}
          onChange={(e) => {
            play.stop();
            dispatch({
              type: "previewTime",
              time: SLOTS[Number(e.target.value)],
            });
          }}
        />
        <p id={`${id}-hint`} className="visually-hidden">
          {t(lang, "timeHint")}
        </p>
      </div>
    </div>
  );
}
