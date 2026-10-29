import { expect, test } from "vitest";
import { nextSlot } from "./demo";

test("the demo starts at the next quarter hour, within the slider's day", () => {
  expect(nextSlot(Date.parse("2026-10-29T09:07:00Z"))).toBe("10:15");
  expect(nextSlot(Date.parse("2026-10-29T09:15:00Z"))).toBe("10:15");
  expect(nextSlot(Date.parse("2026-10-29T22:40:00Z"))).toBe("21:00");
  expect(nextSlot(Date.parse("2026-10-29T03:00:00Z"))).toBe("06:00");
});
