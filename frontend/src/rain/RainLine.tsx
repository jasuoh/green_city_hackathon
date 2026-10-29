import { useEffect, useMemo, useState } from "react";
import { useApp } from "../app/state";
import { berlinToUtc } from "../app/sun";
import { t } from "../i18n";
import { buildTrack } from "../nav/navMath";
import { clockText } from "../planner/timeSlots";
import { departures, frameIndex, routeRain } from "./rainMath";
import { rainLine, slotChips } from "./rainText";
import "./rain.css";

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(
    new Date(),
  );

/**
 * Rain on the cool route at the time you reach each part of it, and when to leave to stay dry
 * (#82). Only for today: the radar sees two hours ahead.
 */
export function RainLine() {
  const { state, dispatch } = useApp();
  const { radar, route, date, routeTime, language: lang } = state;
  const track = useMemo(() => route && buildTrack(route.cool_safe), [route]);
  // the clock, a minute at a time: departures already past are not offered
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const fastTrack = useMemo(() => route && buildTrack(route.fastest), [route]);
  if (!radar || !route || !track || !fastTrack || date !== today()) return null;

  const duration = route.cool_safe.time_s;
  const leave = berlinToUtc(`${date}T${routeTime}`);
  const inWindow = frameIndex(radar, leave) >= 0;
  const rain = inWindow ? routeRain(radar, track, duration, leave) : null;
  const fast = inWindow
    ? routeRain(radar, fastTrack, route.fastest.time_s, leave)
    : null;
  // the fastest route only when its rain differs: then the choice of route matters
  const fastDiffers =
    rain && fast && rainLine(fast, lang) !== rainLine(rain, lang);
  // from now, or from the radar's first frame if the clock is behind it
  const from = Math.max(now, Date.parse(radar.frames[0].time));
  const chips = slotChips(departures(radar, track, duration, from));
  const anyWet = chips.some((c) => !c.dry);

  return (
    <section className="rain-line" aria-label={t(lang, "rainLabel")}>
      <p
        className={rain && rain.wetAtM !== null ? "rain-text wet" : "rain-text"}
        aria-live="polite"
      >
        <span className="swatch rain" aria-hidden="true" />
        {rain ? rainLine(rain, lang) : t(lang, "rainOutOfWindow")}
        {radar.demo && <span className="rain-demo">{t(lang, "rainDemo")}</span>}
      </p>
      {fastDiffers && (
        <p className="rain-fast">
          {t(lang, "rainFastest").replace("{line}", rainLine(fast, lang))}
        </p>
      )}
      {anyWet && (
        <div className="rain-when">
          <span className="rain-when-label">{t(lang, "rainWhen")}</span>
          <ul>
            {chips.map((c) => (
              <li key={c.time}>
                <button
                  type="button"
                  className={`chip ${c.dry ? "dry" : "wet"}${c.best ? " best" : ""}`}
                  aria-pressed={c.time === routeTime}
                  onClick={() => dispatch({ type: "setTime", time: c.time })}
                >
                  {clockText(c.time, lang)}
                  <span className="chip-note">
                    {c.best
                      ? t(lang, "rainBest")
                      : t(lang, c.dry ? "rainWhenDry" : "rainWhenWet")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="rain-source">{radar.attribution}</p>
    </section>
  );
}
