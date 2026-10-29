import { expect, test } from "vitest";
import { aheadSlots, playsRain, playStart, playStep } from "./playback";

const LAST = 60; // 06:00 … 21:00 in 15-minute slots

test("play starts where the slider is, or from the morning when it is at the end", () => {
  expect(playStart(36, LAST)).toBe(36);
  expect(playStart(0, LAST)).toBe(0);
  expect(playStart(LAST, LAST)).toBe(0);
});

test("each step moves one slot on and stops at the evening", () => {
  expect(playStep(36, LAST)).toEqual({ index: 37, done: false });
  expect(playStep(LAST - 1, LAST)).toEqual({ index: LAST, done: true });
  expect(playStep(LAST, LAST)).toEqual({ index: LAST, done: true });
});

test("the next slots are fetched ahead while playing, never past the evening", () => {
  const slots = ["06:00", "06:15", "06:30", "06:45", "07:00"];
  expect(aheadSlots(slots, 1, 3)).toEqual(["06:30", "06:45", "07:00"]);
  expect(aheadSlots(slots, 3, 3)).toEqual(["07:00"]);
  expect(aheadSlots(slots, 4, 3)).toEqual([]);
});

test("play runs the rain radar when its layer is on, a radar is loaded and the day is today", () => {
  const base = {
    layers: { rain: true },
    radar: { frames: [{}, {}] },
    date: "2026-10-29",
  };
  expect(playsRain(base, "2026-10-29")).toBe(true);
  expect(playsRain({ ...base, layers: { rain: false } }, "2026-10-29")).toBe(
    false,
  );
  expect(playsRain({ ...base, radar: null }, "2026-10-29")).toBe(false);
  expect(playsRain({ ...base, radar: { frames: [] } }, "2026-10-29")).toBe(
    false,
  );
  expect(playsRain(base, "2026-10-30")).toBe(false);
});
