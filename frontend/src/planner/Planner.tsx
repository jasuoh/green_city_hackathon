import { type ReactNode, useEffect, useState } from "react";
import { fetchPlaces } from "../api/client";
import type { NamedPlace } from "../api/types";
import { useApp } from "../app/state";
import { messageFor } from "../errors";
import { t } from "../i18n";
import { RainLine } from "../rain/RainLine";
import { DataNotice } from "./DataNotice";
import { Directions } from "./Directions";
import { ModeSwitch } from "./ModeSwitch";
import { samePlace } from "./places";
import { PlaceSearch } from "./PlaceSearch";
import { TimeControl } from "./TimeControl";
import { RouteCard } from "./RouteCard";
import { ShareButton } from "./ShareButton";
import { cardModel } from "./routeCardModel";
import { useRoute } from "./useRoute";
import { WeatherLine } from "./WeatherLine";
import { WinterToggle } from "./WinterToggle";
import "./planner.css";

/**
 * The planner section of the panel: start, destination, mode, winter, and the route request.
 * `routeActions` (the simulation button) shows below the route card once a route is ready.
 */
export function Planner({ routeActions }: { routeActions?: ReactNode }) {
  const { state, dispatch } = useApp();
  const lang = state.language;
  // the day plays (the route follows when it stops); the rain radar plays without the route
  const dayPlaying = state.playing && state.rainFrame === null;
  const route = useRoute();
  const [places, setPlaces] = useState<NamedPlace[]>([]);
  // a new key gives both fields a fresh start, so text without a chosen place goes too
  const [trip, setTrip] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    // without the quick choices the search and the map click still work
    fetchPlaces(controller.signal).then(setPlaces, () => {});
    return () => controller.abort();
  }, []);

  return (
    <section className="planner" aria-label={t(lang, "panelLabel")}>
      <DataNotice />
      {/* the empty start screen says what the app does; gone once a point is chosen */}
      {!state.start && !state.end && (
        <p className="intro">{t(lang, "introLine")}</p>
      )}
      <PlaceSearch key={`start-${trip}`} which="start" places={places} />
      <PlaceSearch key={`end-${trip}`} which="end" places={places} />
      <p className="hint">{t(lang, "mapHint")}</p>
      {(state.start || state.end) && (
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            dispatch({ type: "clearTrip" });
            setTrip((n) => n + 1);
          }}
        >
          {t(lang, "clearTrip")}
        </button>
      )}
      <div className="trip-row">
        <ModeSwitch />
        <WinterToggle />
      </div>
      <TimeControl />
      <WeatherLine />
      {/* always mounted, so screen readers announce changes; "ready" is only heard, the card shows it */}
      <p className="route-status" aria-live="polite">
        {samePlace(state.start, state.end) && t(lang, "samePlace")}
        {route.state === "loading" && t(lang, "routeLoading")}
        {route.state === "ready" && state.route && (
          <span className="visually-hidden">
            {`${t(lang, "routeReady")}: ${cardModel(state.route, lang).finding}`}
          </span>
        )}
        {route.state === "error" && messageFor(route.error, lang)}
      </p>
      {/* always mounted, so the note is announced when play starts */}
      <p className={dayPlaying ? "hint" : "visually-hidden"} aria-live="polite">
        {dayPlaying ? t(lang, "routeAfterPlay") : ""}
      </p>
      {route.state === "ready" && (
        <>
          <div className={dayPlaying ? "route-stale" : undefined}>
            <RouteCard />
            <RainLine />
          </div>
          {routeActions}
          <ShareButton />
          <Directions />
        </>
      )}
    </section>
  );
}
