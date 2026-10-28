import { useApp } from "../app/state";
import { t } from "../i18n";

type Props = {
  onSimulate: () => void;
  problem: "navTooShort" | null; // why the last start failed
};

/** Starts the time-lapse walk (or ride) along the cool & safe route. */
export function SimulateButton({ onSimulate, problem }: Props) {
  const { state } = useApp();
  const lang = state.language;
  return (
    <div className="simulate">
      <button type="button" className="button-primary" onClick={onSimulate}>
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
