import { expect, test } from "vitest";
import { fitPadding } from "./padding";

test("wide screens keep the points clear of the panel on the left", () => {
  expect(fitPadding(1280, 800)).toEqual({
    top: 80,
    bottom: 80,
    left: 380 + 2 * 16 + 40,
    right: 80,
  });
});

test("phones keep the points above the collapsed bottom sheet", () => {
  const p = fitPadding(390, 844);
  expect(p.bottom).toBeGreaterThanOrEqual(Math.round(844 * 0.4));
  expect(p.left).toBe(40);
  // the routes stay clear of the 44 px map controls on the right
  expect(p.right).toBeGreaterThanOrEqual(44 + 10);
  // the visible part above the sheet still has room for the route
  expect(844 - p.top - p.bottom).toBeGreaterThan(300);
});

test("600 px is still a phone", () => {
  expect(fitPadding(600, 800).left).toBe(40);
  expect(fitPadding(601, 800).left).toBe(380 + 2 * 16 + 40);
});

test("phones also keep the points above the attribution, which sits on the sheet", () => {
  expect(fitPadding(390, 844, 110).bottom - fitPadding(390, 844).bottom).toBe(
    110,
  );
  expect(fitPadding(1280, 800, 110).bottom).toBe(80);
});
