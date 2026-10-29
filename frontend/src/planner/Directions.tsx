import { useEffect, useState } from "react";
import { fetchDirections } from "../api/client";
import type { DirectionsResponse, Language, RouteResponse } from "../api/types";
import { useApp } from "../app/state";
import { messageFor } from "../errors";
import { formatDistance } from "../format";
import { t } from "../i18n";
import { routeLine } from "./directionsRequest";

type Answer = {
  route: RouteResponse;
  language: Language;
  directions?: DirectionsResponse;
  error?: unknown;
};

/**
 * Turn-by-turn directions for the cool & safe route, asked again when the route or the language
 * changes. A failure shows a message here; the route itself stays.
 */
export function Directions() {
  const { state } = useApp();
  const { route, language } = state;
  const [answer, setAnswer] = useState<Answer>();
  // folded by default, so the panel stays short; opened, it stays open for this route
  const [openFor, setOpenFor] = useState<RouteResponse | null>(null);

  useEffect(() => {
    if (!route) return;
    const controller = new AbortController();
    fetchDirections(
      routeLine(route.cool_safe.geojson),
      route.mode,
      language,
      controller.signal,
    ).then(
      (directions) => setAnswer({ route, language, directions }),
      (error: unknown) => {
        if ((error as Error).name !== "AbortError")
          setAnswer({ route, language, error });
      },
    );
    return () => controller.abort();
  }, [route, language]);

  if (!route) return null;
  // an answer for an older route or language counts as not yet answered
  const current =
    answer?.route === route && answer.language === language
      ? answer
      : undefined;
  const directions = current?.directions;
  const maneuvers = directions?.maneuvers;

  return (
    <section className="directions" aria-live="polite">
      {!current && <p className="hint">{t(language, "directionsLoading")}</p>}
      {current?.error !== undefined && (
        <p className="message">{messageFor(current.error, language)}</p>
      )}
      {maneuvers?.length === 0 && (
        <p className="hint">{t(language, "directionsNone")}</p>
      )}
      {directions && maneuvers && maneuvers.length > 0 && (
        <details
          open={openFor === route}
          onToggle={(e) => setOpenFor(e.currentTarget.open ? route : null)}
        >
          <summary>
            {t(language, "directionsTitle").replace(
              "{n}",
              String(maneuvers.length),
            )}
          </summary>
          <ol>
            {maneuvers.map((m, i) => (
              <li key={i}>
                {m.instruction}
                {m.length_m > 0 && (
                  <span className="num">
                    {" "}
                    {formatDistance(m.length_m, language)}
                  </span>
                )}
              </li>
            ))}
          </ol>
          <p className="hint">
            {t(language, "directionsSource").replace(
              "{source}",
              directions.source,
            )}
          </p>
        </details>
      )}
    </section>
  );
}
