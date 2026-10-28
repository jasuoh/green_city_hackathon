import { useApp } from "../app/state";
import { t } from "../i18n";

/** Winter mode: the cool route looks for sun instead of shade. */
export function WinterToggle() {
  const { state, dispatch } = useApp();
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={state.season === "winter"}
        onChange={() => dispatch({ type: "toggleWinter" })}
      />
      {t(state.language, "winterLabel")}
    </label>
  );
}
