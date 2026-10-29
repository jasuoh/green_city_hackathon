import { useId } from "react";
import type { Messages } from "../i18n";
import { t } from "../i18n";
import { AIR_COLORS } from "../map/layers/style";
import { dangerShown, type LayerId, useApp } from "./state";
import "./legend.css";

type Row = { swatch: string; label: keyof Messages; layer?: LayerId };

// Top to bottom as on the map: routes first, then the layers they lie on
export const ROWS: Row[] = [
  { swatch: "route-fast", label: "legendFast" },
  { swatch: "route-cool", label: "legendCool" },
  { swatch: "sun", label: "legendSunny" },
  { swatch: "buildings", label: "layerBuildings", layer: "buildings" },
  { swatch: "danger", label: "layerDanger", layer: "danger" },
  { swatch: "tree", label: "layerTrees", layer: "trees" },
  { swatch: "shadow", label: "layerShadows", layer: "shadows" },
  { swatch: "green", label: "layerGreen", layer: "green" },
  // Water is drawn by the green layer, so it has no switch of its own
  { swatch: "water", label: "legendWater" },
  { swatch: "air", label: "airLayer", layer: "air" },
  { swatch: "rain", label: "rainLayer", layer: "rain" },
];

// The fine dust scale is the layer's own (not a design token), so it comes from its paint
const AIR_SCALE = `linear-gradient(to right, ${AIR_COLORS.clean}, ${AIR_COLORS.middle}, ${AIR_COLORS.dusty})`;

/** Every map colour with its meaning, and the switch of each layer. */
export function Legend() {
  const { state, dispatch } = useApp();
  const lang = state.language;
  const dangerHintId = useId();
  const dangerWhy = state.layers.danger && !dangerShown(state);
  return (
    <fieldset className="legend">
      <legend>{t(lang, "legendLabel")}</legend>
      <ul>
        {ROWS.map(({ swatch, label, layer }) => {
          const text = t(
            lang,
            label === "legendSunny" && state.season === "winter"
              ? "legendShady"
              : label,
          );
          const mark = (
            <span
              className={`swatch ${swatch}`}
              style={swatch === "air" ? { background: AIR_SCALE } : undefined}
              aria-hidden="true"
            />
          );
          return (
            <li key={swatch}>
              {layer ? (
                <label className="check">
                  <input
                    type="checkbox"
                    // the danger switch can be on while nothing shows: say why
                    aria-describedby={
                      layer === "danger" && dangerWhy ? dangerHintId : undefined
                    }
                    checked={state.layers[layer]}
                    onChange={() => dispatch({ type: "toggleLayer", layer })}
                  />
                  {mark}
                  {text}
                </label>
              ) : (
                <span className="legend-row">
                  {mark}
                  {text}
                </span>
              )}
              {layer === "danger" && dangerWhy && (
                <p id={dangerHintId} className="hint">
                  {t(lang, "dangerNeedsBike")}
                </p>
              )}
              {layer === "air" && state.layers.air && (
                <p className="hint">{t(lang, "airLegend")}</p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="hint">{t(lang, "legendZoomHint")}</p>
    </fieldset>
  );
}
