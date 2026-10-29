// The season of the map's look (trees and green areas), from the chosen date only: "Winter: Sonne
// suchen" changes the route, not the look (#122). Visual only: the shade computation does not
// change with it (bare trees in winter would also mean less tree shade).

export type MapSeason = "spring" | "summer" | "autumn" | "winter";

/** Meteorological season of a YYYY-MM-DD date; summer when the date is not valid. */
export function seasonOf(date: string): MapSeason {
  const month = Number(/^\d{4}-(\d{2})-\d{2}$/.exec(date)?.[1]);
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  if (month === 12 || month === 1 || month === 2) return "winter";
  return "summer";
}
