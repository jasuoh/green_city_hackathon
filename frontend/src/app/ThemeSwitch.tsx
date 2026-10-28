import { useId } from "react";
import { t } from "../i18n";
import { useApp } from "./state";
import type { ThemeSetting } from "./theme";

/** Hell / Dunkel / Automatisch as a native select with a visible label. */
export function ThemeSwitch() {
  const { state, dispatch } = useApp();
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{t(state.language, "themeLabel")}</label>
      <select
        id={id}
        value={state.theme}
        onChange={(e) =>
          dispatch({ type: "setTheme", theme: e.target.value as ThemeSetting })
        }
      >
        <option value="light">{t(state.language, "themeLight")}</option>
        <option value="dark">{t(state.language, "themeDark")}</option>
        <option value="auto">{t(state.language, "themeAuto")}</option>
      </select>
    </div>
  );
}
