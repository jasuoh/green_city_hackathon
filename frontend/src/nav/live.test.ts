import { expect, test } from "vitest";
import { liveSlot, REROUTE_PAUSE, shouldReroute } from "./live";

test("the live time is now in Heilbronn on a 5-minute grid", () => {
  // 13:07:59 UTC on 29 October 2026 is 14:07 in Berlin (CET, after the clock change)
  expect(liveSlot(new Date("2026-10-29T13:07:59Z"))).toEqual({
    date: "2026-10-29",
    time: "14:05",
  });
  // summer time: 22:59 UTC on 15 July is 00:59 on 16 July in Berlin
  expect(liveSlot(new Date("2026-07-15T22:59:00Z"))).toEqual({
    date: "2026-07-16",
    time: "00:55",
  });
  expect(liveSlot(new Date("2026-10-29T13:10:00Z")).time).toBe("14:10");
});

test("off the route twice and long enough after the last reroute: a new route", () => {
  const t0 = 1_000_000;
  expect(shouldReroute(2, t0, t0 + REROUTE_PAUSE)).toBe(true);
  expect(shouldReroute(3, 0, t0)).toBe(true);
});

test("once off the route is not enough, nor is a reroute that just happened", () => {
  const t0 = 1_000_000;
  expect(shouldReroute(1, 0, t0)).toBe(false);
  expect(shouldReroute(2, t0, t0 + REROUTE_PAUSE - 1)).toBe(false);
});
