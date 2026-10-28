// One place that turns API errors into sentences for the user; raw errors are never shown.
import { ApiError } from "./api/client";
import type { Language } from "./api/types";
import { t } from "./i18n";

/** The message for `error` in `lang`: too far from a path, no connection, no data, no directions. */
export function messageFor(error: unknown, lang: Language): string {
  if (error instanceof ApiError) {
    // routing.snap: "(lon, lat) is more than 300 m from the bike network"
    if (error.status === 422 && /more than \d+ m from/.test(error.detail))
      return t(lang, "errorTooFar");
    if (error.status === 404) return t(lang, "errorNoConnection");
    if (error.status === 503) return t(lang, "errorNoData");
    if (error.status === 502) return t(lang, "errorNoDirections");
  }
  return t(lang, "errorGeneric");
}
