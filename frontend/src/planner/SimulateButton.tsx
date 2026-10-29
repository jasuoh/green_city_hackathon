import type { Ref } from "react";
import type { NavProblem } from "../nav/useNavigation";
import { useApp } from "../app/state";
import { t } from "../i18n";

type Props = {
  onSimulate: () => void;
  onStart: () => void; // the real walk with GPS (#65)
  problem: NavProblem | null; // why the last start failed
  ref?: Ref<HTMLButtonElement>; // App puts the focus back here when navigation ends
};

/** Starts the real walk (or ride) with GPS, or the time-lapse along the cool & safe route. */
export function SimulateButton({ onSimulate, onStart, problem, ref }: Props) {
  const { state } = useApp();
  const lang = state.language;
  return (
    <div className="simulate">
      <button
        ref={ref}
        type="button"
        className="button-primary"
        onClick={onStart}
      >
        {t(lang, "navStart")}
      </button>
      <button type="button" className="button-secondary" onClick={onSimulate}>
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
