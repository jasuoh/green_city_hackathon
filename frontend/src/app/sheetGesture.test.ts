import { expect, test } from "vitest";
import { afterSwipe } from "./sheetGesture";

test("a swipe up opens the sheet, a swipe down closes it", () => {
  expect(afterSwipe(-60)).toBe(true);
  expect(afterSwipe(60)).toBe(false);
});

test("a short movement is a tap, not a swipe", () => {
  expect(afterSwipe(10)).toBeNull();
  expect(afterSwipe(-10)).toBeNull();
});
