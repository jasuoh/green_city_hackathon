import { useApp } from "../app/state";
import { t } from "../i18n";
import { useWeatherHour } from "./heat";
import { cardModel, splitKeyNumber } from "./routeCardModel";
import { ShadeStrip } from "./ShadeStrip";

/** Both routes side by side, the finding in large type, and the shade strip of the cool route. */
export function RouteCard() {
  const { state } = useApp();
  const { route, language } = state;
  const hour = useWeatherHour(route?.time ?? `${state.date}T${state.time}`);
  if (!route) return null;
  const model = cardModel(route, language, hour);
  return (
    <section className="route-card" aria-label={t(language, "cardLabel")}>
      {/* announced through the planner's status line, which stays mounted */}
      <p className="finding">
        <KeyNumber text={model.finding} />
      </p>
      {model.heat && <p className="hint">{model.heat}</p>}
      <table>
        <thead>
          <tr>
            <th scope="col">{t(language, "colRoute")}</th>
            <th scope="col">{t(language, "colLength")}</th>
            <th scope="col">{t(language, "colTime")}</th>
            <th scope="col">
              {t(language, route.rain ? "colCover" : "colShade")}
            </th>
            <th scope="col">{t(language, "colDanger")}</th>
          </tr>
        </thead>
        <tbody>
          {model.rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">
                <span className={`route-swatch ${r.key}`} aria-hidden="true" />
                {r.label}
              </th>
              <td>{r.distance}</td>
              <td>{r.duration}</td>
              <td>{r.shade}</td>
              <td>
                {r.danger === "–" ? (
                  <>
                    <span aria-hidden="true">–</span>
                    <span className="visually-hidden">
                      {t(language, "dangerNoData")}
                    </span>
                  </>
                ) : (
                  r.danger
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <ShadeStrip
        variant={route.cool_safe}
        language={language}
        cover={!!route.rain}
      />
    </section>
  );
}

/** The finding's key number in large type. */
function KeyNumber({ text }: { text: string }) {
  const parts = splitKeyNumber(text);
  if (!parts) return text;
  return (
    <>
      {parts[0]}
      <span className="num">{parts[1]}</span>
      {parts[2]}
    </>
  );
}
