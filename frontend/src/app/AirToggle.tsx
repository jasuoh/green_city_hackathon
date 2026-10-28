import { t } from "../i18n";
import { useApp } from "./state";

/** The switch for the fine dust layer, with what its colours mean (until the legend, #36). */
export function AirToggle() {
  const { state, dispatch } = useApp();
  const lang = state.language;
  return (
    <section className="layer-switch">
      <label className="check">
        <input
          type="checkbox"
          checked={state.layers.air}
          onChange={() => dispatch({ type: "toggleLayer", layer: "air" })}
          aria-describedby={state.layers.air ? "air-legend" : undefined}
        />
        {t(lang, "airLayer")}
      </label>
      {state.layers.air && (
        <p id="air-legend" className="hint">
          {t(lang, "airLegend")}
        </p>
      )}
    </section>
  );
}
