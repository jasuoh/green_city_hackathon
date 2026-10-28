import { useEffect, useState } from "react";
import { fetchPlaces } from "../api/client";
import type { NamedPlace } from "../api/types";
import { useApp } from "../app/state";
import { messageFor } from "../errors";
import { t } from "../i18n";
import { Directions } from "./Directions";
import { ModeSwitch } from "./ModeSwitch";
import { PlaceSearch } from "./PlaceSearch";
import { TimeControl } from "./TimeControl";
import { RouteCard } from "./RouteCard";
import { cardModel } from "./cardModel";
import { useRoute } from "./useRoute";
import { WinterToggle } from "./WinterToggle";
import "./planner.css";

/** The planner section of the panel: start, destination, mode, winter, and the route request. */
export function Planner() {
  const { state } = useApp();
  const lang = state.language;
  const route = useRoute();
  const [places, setPlaces] = useState<NamedPlace[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    // without the quick choices the search and the map click still work
    fetchPlaces(controller.signal).then(setPlaces, () => {});
    return () => controller.abort();
  }, []);

  return (
    <section className="planner" aria-label={t(lang, "panelLabel")}>
      <PlaceSearch which="start" places={places} />
      <PlaceSearch which="end" places={places} />
      <p className="hint">{t(lang, "mapHint")}</p>
      <ModeSwitch />
      <WinterToggle />
      <TimeControl />
      <p className="route-status" aria-live="polite">
        {route.state === "loading" && t(lang, "routeLoading")}
        {route.state === "ready" && t(lang, "routeReady")}
        {route.state === "ready" && state.route && (
          <span className="visually-hidden">
            {`: ${cardModel(state.route, lang).finding}`}
          </span>
        )}
        {route.state === "error" && messageFor(route.error, lang)}
      </p>
      {route.state === "ready" && (
        <>
          <RouteCard />
          <Directions />
        </>
      )}
    </section>
  );
}
