import { useApp } from "../app/state";
import { t } from "../i18n";
import { cardModel } from "./routeCard";
import { ShadeStrip } from "./ShadeStrip";

/** Both routes side by side, the finding in large type, and the shade strip of the cool route. */
export function RouteCard() {
  const { state } = useApp();
  const { route, language } = state;
  if (!route) return null;
  const model = cardModel(route, language);
  return (
    <section className="route-card" aria-label={t(language, "cardLabel")}>
      <p className="finding">{model.finding}</p>
      <table>
        <thead>
          <tr>
            <th scope="col">{t(language, "colRoute")}</th>
            <th scope="col">{t(language, "colLength")}</th>
            <th scope="col">{t(language, "colTime")}</th>
            <th scope="col">{t(language, "colShade")}</th>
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
              <td>{r.danger}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <ShadeStrip variant={route.cool_safe} language={language} />
    </section>
  );
}
