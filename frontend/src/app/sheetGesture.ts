// The planner as a bottom sheet on phones: the handle opens and closes it by tap or swipe.

const SWIPE = 30; // px of vertical movement that make a swipe instead of a tap

/** Whether the sheet is open after a vertical movement of `dy` px; null for a tap. */
export function afterSwipe(dy: number): boolean | null {
  if (Math.abs(dy) < SWIPE) return null;
  return dy < 0;
}
