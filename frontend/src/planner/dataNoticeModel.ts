import type { Health } from "../api/types";
import type { Messages } from "../i18n";

/** The notice for the data the backend runs on; null (no notice) for the whole city. */
export function dataNoticeKey(health: Health | null): keyof Messages | null {
  if (health?.data === "full") return null;
  if (health?.data === "demo") return "dataDemo";
  // no answer at all: the backend is down, so no route works either
  return health?.data === "sample" ? "dataSample" : "dataMissing";
}
