import { useEffect, useMemo, useRef } from "react";
import type { Language, RouteResponse } from "../api/types";
import { useApp } from "../app/state";
import { berlinToUtc } from "../app/sun";
import { t } from "../i18n";
import { rainAhead } from "../rain/rainAhead";
import { navRainText } from "../rain/rainText";
import {
  buildTrack,
  distanceText,
  pillKind,
  sunSummary,
  turnText,
} from "./navMath";
import type { Navigation } from "./useNavigation";
import "./nav.css";

const WHERE = {
  shade: "navInShade",
  half: "navInHalf",
  sun: "navInSun",
} as const;

type Props = { nav: Navigation; route: RouteResponse; language: Language };

/**
 * While navigating: distance and time left, shade here and now, the next turn, stop and follow.
 * The real walk shows "Finding your location" until the first position arrives.
 */
export function NavPanel({ nav, route, language: lang }: Props) {
  const panel = useRef<HTMLElement>(null);
  const stopButton = useRef<HTMLButtonElement>(null);
  // the planner (and the button that started this) is hidden now: keep the focus in reach
  useEffect(() => stopButton.current?.focus(), []);
  // its height, so the map's attribution can sit above the bottom sheet on phones (nav.css)
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() =>
      root.style.setProperty("--nav-sheet", `${el.offsetHeight}px`),
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--nav-sheet");
    };
  }, []);
  const { state } = useApp();
  const track = useMemo(() => buildTrack(route.cool_safe), [route]);
  const v = nav.view;
  if (!v)
    return (
      <section
        ref={panel}
        className="panel nav-panel"
        aria-label={t(lang, "navLabel")}
      >
        <p className="nav-turn" role="status">
          {t(lang, nav.waiting ?? "navLocating")}
        </p>
        <div className="nav-actions">
          <button
            ref={stopButton}
            type="button"
            className="button-primary"
            onClick={nav.stop}
          >
            {t(lang, "navStop")}
          </button>
        </div>
      </section>
    );

  // rain ahead on the route's clock: the walk left at the route's time and keeps its pace
  // (the simulation is a time-lapse of it); a real walk (GPS, #65) needs the wall clock instead
  const ahead =
    state.radar && v.simulated && !v.arrived
      ? rainAhead(
          state.radar,
          track,
          route.cool_safe.time_s,
          berlinToUtc(`${state.date}T${state.routeTime}`),
          Math.max(0, track.total - v.left),
        )
      : null;

  const sun = sunSummary(route, lang);
  const turn = turnText(v.turn, lang);
  const pill = pillKind(v.offRoute, sun.night, v.kind);

  return (
    <section
      ref={panel}
      className="panel nav-panel"
      aria-label={t(lang, "navLabel")}
    >
      {/* mounted for the whole walk, so screen readers announce the arrival */}
      <p className="visually-hidden" role="status">
        {v.arrived ? t(lang, "navArrived") : ""}
      </p>
      {v.arrived ? (
        <p className="nav-big" aria-hidden="true">
          {t(lang, "navArrived")}
        </p>
      ) : (
        <>
          <p className="nav-big num">
            {distanceText(v.left, lang)} · {v.minutesLeft} min
          </p>
          {pill === "off" ? (
            <p className="nav-pill">
              <span className="nav-swatch off" aria-hidden="true" />
              {t(lang, "navOffRoute").replace(
                "{dist}",
                distanceText(v.offRoute!, lang),
              )}
            </p>
          ) : pill === "night" ? (
            <p className="nav-pill">{t(lang, "navNight")}</p>
          ) : (
            <p className="nav-pill">
              <span className={`nav-swatch ${pill}`} aria-hidden="true" />
              {t(lang, route.mode === "walk" ? "navWalking" : "navRiding")}{" "}
              {t(lang, WHERE[pill])}
            </p>
          )}
          {ahead && (
            <p className="nav-pill nav-rain">
              <span className="nav-swatch rain" aria-hidden="true" />
              {navRainText(ahead, lang)}
            </p>
          )}
          {turn && <p className="nav-turn">{turn}</p>}
          {v.rerouteFailed && (
            <p className="hint">{t(lang, "navRerouteFailed")}</p>
          )}
        </>
      )}
      <p className="hint">
        {sun.line}
        {v.simulated && ` · ${t(lang, "navSimulation")}`}
      </p>
      <div className="nav-actions">
        <button
          ref={stopButton}
          type="button"
          className="button-primary"
          onClick={nav.stop}
        >
          {t(lang, "navStop")}
        </button>
        {!v.follow && !v.arrived && (
          <button
            type="button"
            className="button-secondary"
            onClick={() => nav.setFollow(true)}
          >
            {t(lang, "navFollow")}
          </button>
        )}
      </div>
    </section>
  );
}
