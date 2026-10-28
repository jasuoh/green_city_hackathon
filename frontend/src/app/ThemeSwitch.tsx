import { t } from "../i18n";
import { useApp } from "./state";
import { nextTheme, type ThemeSetting } from "./theme";

const NAME = {
  light: "themeLight",
  dark: "themeDark",
  auto: "themeAuto",
} as const;

/** Sun, moon, or half and half for "Automatisch" (follows the sun at the chosen time). */
function ThemeIcon({ setting }: { setting: ThemeSetting }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="theme-icon">
      {setting === "light" && (
        <>
          <circle cx="10" cy="10" r="4" />
          <path d="M10 1v3M10 16v3M1 10h3M16 10h3M3.6 3.6l2.1 2.1M14.3 14.3l2.1 2.1M3.6 16.4l2.1-2.1M14.3 5.7l2.1-2.1" />
        </>
      )}
      {setting === "dark" && (
        <path d="M15 12.5A6.5 6.5 0 0 1 7.5 5a6.5 6.5 0 1 0 7.5 7.5z" />
      )}
      {setting === "auto" && (
        <>
          <circle cx="10" cy="10" r="7" />
          <path className="fill" d="M10 3a7 7 0 0 1 0 14z" />
        </>
      )}
    </svg>
  );
}

/** One compact button that cycles Automatisch → Hell → Dunkel; its label says the current one. */
export function ThemeSwitch() {
  const { state, dispatch } = useApp();
  const lang = state.language;
  const label = `${t(lang, "themeLabel")}: ${t(lang, NAME[state.theme])}`;
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      title={label}
      onClick={() =>
        dispatch({ type: "setTheme", theme: nextTheme(state.theme) })
      }
    >
      <ThemeIcon setting={state.theme} />
    </button>
  );
}
