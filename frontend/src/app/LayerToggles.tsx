import { t } from "../i18n";
import { type LayerId, useApp } from "./state";
import "./layerToggles.css";

const GREEN_LAYERS: { layer: LayerId; label: "layerGreen" | "layerTrees" }[] = [
  { layer: "green", label: "layerGreen" },
  { layer: "trees", label: "layerTrees" },
];

/** Switches for the green zones (until the legend, #36, takes over all layer switches). */
export function LayerToggles() {
  const { state, dispatch } = useApp();
  return (
    <fieldset className="layer-toggles">
      <legend>{t(state.language, "layersLabel")}</legend>
      {GREEN_LAYERS.map(({ layer, label }) => (
        <label key={layer} className="check">
          <input
            type="checkbox"
            checked={state.layers[layer]}
            onChange={() => dispatch({ type: "toggleLayer", layer })}
          />
          {t(state.language, label)}
        </label>
      ))}
    </fieldset>
  );
}
