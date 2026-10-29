import { expect, test } from "vitest";
import { afterSwipe, clickToggles } from "./sheetGesture";

test("a swipe up opens the sheet, a swipe down closes it", () => {
  expect(afterSwipe(-60)).toBe(true);
  expect(afterSwipe(60)).toBe(false);
});

test("a short movement is a tap, not a swipe", () => {
  expect(afterSwipe(10)).toBeNull();
  expect(afterSwipe(-10)).toBeNull();
});

test("the click that ends a swipe does not toggle again", () => {
  expect(clickToggles(1, true)).toBe(false);
  expect(clickToggles(1, false)).toBe(true);
});

test("Enter and Space always toggle, even right after a swipe", () => {
  expect(clickToggles(0, true)).toBe(true);
  expect(clickToggles(0, false)).toBe(true);
});
