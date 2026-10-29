// The play button of the time slider (#84): the day runs slot by slot, the shadows follow at once
// and the route is asked for once when it stops.

/** Where play starts: at the slider, or from the morning when the slider is at the evening. */
export function playStart(index: number, last: number): number {
  return index >= last ? 0 : index;
}

/** The next slot; `done` once the evening is reached, so play stops there. */
export function playStep(
  index: number,
  last: number,
): { index: number; done: boolean } {
  const next = Math.min(index + 1, last);
  return { index: next, done: next >= last };
}

/** The `count` slots after `index`, whose shadow tiles load ahead while playing. */
export function aheadSlots(
  slots: readonly string[],
  index: number,
  count: number,
): string[] {
  return slots.slice(index + 1, index + 1 + count);
}
