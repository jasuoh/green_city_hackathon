import { useEffect, useState } from "react";
import { fetchHealth } from "../api/client";
import type { Health } from "../api/types";
import { useApp } from "../app/state";
import { t } from "../i18n";
import { dataNoticeKey } from "./dataNoticeModel";

/** A line when the backend lacks the full city data (sample or none); hidden otherwise. */
export function DataNotice() {
  const { state } = useApp();
  // undefined: not answered yet, so nothing flashes up on a normal start
  const [health, setHealth] = useState<Health | null | undefined>(undefined);

  useEffect(() => {
    const controller = new AbortController();
    fetchHealth(controller.signal).then(setHealth, () => {
      if (!controller.signal.aborted) setHealth(null);
    });
    return () => controller.abort();
  }, []);

  const key = health === undefined ? null : dataNoticeKey(health);
  if (!key) return null;
  return (
    <p className="data-notice" role="status">
      {t(state.language, key)}
    </p>
  );
}
