import { useApp } from "./state";

/** One compact button: shows the other language and switches to it. */
export function LanguageSwitch() {
  const { state, dispatch } = useApp();
  const other = state.language === "de" ? "en" : "de";
  return (
    <button
      type="button"
      className="icon-button"
      lang={other}
      // the label is in the language it switches to, so its speakers find it
      aria-label={
        other === "en" ? "Switch to English" : "Auf Deutsch umstellen"
      }
      title={other === "en" ? "English" : "Deutsch"}
      onClick={() => dispatch({ type: "setLanguage", language: other })}
    >
      {other.toUpperCase()}
    </button>
  );
}
