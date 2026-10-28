import { useEffect, useRef } from "react";
import type { Language, RouteResponse } from "../api/types";
import { formatShare } from "../format";
import { t } from "../i18n";
import { clockText } from "../planner/timeSlots";
import { distanceText, turnText } from "./navMath";
import type { Navigation } from "./useNavigation";
import "./nav.css";

const WHERE = {
  shade: "navInShade",
  half: "navInHalf",
  sun: "navInSun",
} as const;

type Props = { nav: Navigation; route: RouteResponse; language: Language };

/** While navigating: distance and time left, shade here and now, the next turn, stop and follow. */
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
  const v = nav.view;
  if (!v) return null;

  const winter = route.season === "winter";
  const share = t(lang, winter ? "navShareSun" : "navShareShade").replace(
    "{share}",
    formatShare(
      winter ? 1 - route.cool_safe.shade : route.cool_safe.shade,
      lang,
    ),
  );
  const shadowsFor = t(lang, "navShadowsFor").replace(
    "{time}",
    clockText(route.time.slice(11, 16), lang),
  );
  const turn = turnText(v.turn, lang);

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
          {v.offRoute !== null ? (
            <p className="nav-pill">
              <span className="nav-swatch off" aria-hidden="true" />
              {t(lang, "navOffRoute").replace(
                "{dist}",
                distanceText(v.offRoute, lang),
              )}
            </p>
          ) : (
            <p className="nav-pill">
              <span className={`nav-swatch ${v.kind}`} aria-hidden="true" />
              {t(lang, route.mode === "walk" ? "navWalking" : "navRiding")}{" "}
              {t(lang, WHERE[v.kind])}
            </p>
          )}
          {turn && <p className="nav-turn">{turn}</p>}
        </>
      )}
      <p className="hint">
        {share} · {shadowsFor}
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
