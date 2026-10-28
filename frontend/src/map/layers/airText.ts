import type { Language } from "../../api/types";
import { t } from "../../i18n";

/** "Feinstaub PM2.5: 14,2 µg/m³ (gemessen von Sensor-Rädern)" for a measured street. */
export function airText(pm25: number, lang: Language): string {
  const value = new Intl.NumberFormat(lang, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(pm25);
  return t(lang, "airValue").replace("{value}", value);
}
