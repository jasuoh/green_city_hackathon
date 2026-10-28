import type { Ref } from "react";
import { useApp } from "../app/state";
import { t } from "../i18n";

type Props = {
  onSimulate: () => void;
  problem: "navTooShort" | null; // why the last start failed
  ref?: Ref<HTMLButtonElement>; // App puts the focus back here when navigation ends
};

/** Starts the time-lapse walk (or ride) along the cool & safe route. */
export function SimulateButton({ onSimulate, problem, ref }: Props) {
  const { state } = useApp();
  const lang = state.language;
  return (
    <div className="simulate">
      <button
        ref={ref}
        type="button"
        className="button-primary"
        onClick={onSimulate}
      >
        {t(
          lang,
          state.route?.mode === "walk" ? "navSimulateWalk" : "navSimulateBike",
        )}
      </button>
      <p className="hint" role="status">
        {problem && t(lang, problem)}
      </p>
    </div>
  );
}
