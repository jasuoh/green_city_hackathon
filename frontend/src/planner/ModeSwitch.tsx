import type { Mode } from "../api/types";
import { useApp } from "../app/state";
import { t } from "../i18n";

/** Bike or on foot as a radio group (keyboard: arrow keys). */
export function ModeSwitch() {
  const { state, dispatch } = useApp();
  const lang = state.language;
  const options: [Mode, string][] = [
    ["bike", t(lang, "modeBike")],
    ["walk", t(lang, "modeWalk")],
  ];
  return (
    <fieldset className="segmented">
      <legend className="visually-hidden">{t(lang, "modeLabel")}</legend>
      {options.map(([mode, text]) => (
        <label key={mode}>
          <input
            type="radio"
            name="mode"
            value={mode}
            checked={state.mode === mode}
            onChange={() => dispatch({ type: "setMode", mode })}
          />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  );
}
