import { expect, test } from "vitest";
import { resolveTheme } from "./theme";

test("auto follows the sun", () => {
  expect(resolveTheme("auto", 30)).toBe("light");
  expect(resolveTheme("auto", -5)).toBe("dark");
  expect(resolveTheme("auto", null)).toBe("light");
});

test("light and dark ignore the sun", () => {
  expect(resolveTheme("dark", 30)).toBe("dark");
  expect(resolveTheme("light", -5)).toBe("light");
});

test("the sun exactly on the horizon is still light", () => {
  expect(resolveTheme("auto", 0)).toBe("light");
});
