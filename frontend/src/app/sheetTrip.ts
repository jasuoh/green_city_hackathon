// When the planner's bottom sheet closes by itself: for the first route of a new trip.

/**
 * After a route update: the trip (start and destination) the sheet last closed for, and whether
 * it closes now. Once the route is gone, the same trip counts as new again.
 */
export function afterRoute(
  shown: string,
  latest: string,
  hasRoute: boolean,
): { shown: string; collapse: boolean } {
  if (!hasRoute) return { shown: "", collapse: false };
  return { shown: latest, collapse: shown !== latest };
}
