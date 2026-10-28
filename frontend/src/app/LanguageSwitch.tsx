import { useId } from "react";
import type { Language } from "../api/types";
import { t } from "../i18n";
import { useApp } from "./state";

/** Deutsch / English as a native select with a visible label. */
export function LanguageSwitch() {
  const { state, dispatch } = useApp();
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{t(state.language, "languageLabel")}</label>
      <select
        id={id}
        value={state.language}
        onChange={(e) =>
          dispatch({
            type: "setLanguage",
            language: e.target.value as Language,
          })
        }
      >
        <option value="de" lang="de">
          {t(state.language, "languageDe")}
        </option>
        <option value="en" lang="en">
          {t(state.language, "languageEn")}
        </option>
      </select>
    </div>
  );
}
