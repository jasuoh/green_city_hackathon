// Light, dark or "Automatisch": automatic follows the sun at the time chosen in the app,
// not the clock (docs/frontend-plan.md, "Light, dark and the time of day").
export type ThemeSetting = "light" | "dark" | "auto";

/** The theme to show; `sunElevation` in degrees, null while unknown. */
export function resolveTheme(
  setting: ThemeSetting,
  sunElevation: number | null,
): "light" | "dark" {
  if (setting !== "auto") return setting;
  return sunElevation !== null && sunElevation < 0 ? "dark" : "light";
}

/** The theme button cycles Automatisch → Hell → Dunkel. */
export function nextTheme(setting: ThemeSetting): ThemeSetting {
  return setting === "auto" ? "light" : setting === "light" ? "dark" : "auto";
}
