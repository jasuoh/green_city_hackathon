import { expect, test } from "vitest";
import type { Radar } from "../api/types";
import type { Track } from "../nav/navMath";
import { rainAhead } from "./rainAhead";

const T0 = Date.parse("2026-10-29T09:00:00Z");
const MIN = 60_000;

/** 10 × 10 grid over lon 0…10, lat 0…10; 12 frames (an hour). */
function radar(cell: (frame: number, col: number) => number): Radar {
  return {
    frames: Array.from({ length: 12 }, (_, f) => ({
      time: new Date(T0 + f * 5 * MIN).toISOString(),
      mm_h: Array.from({ length: 10 }, () =>
        Array.from({ length: 10 }, (_, c) => cell(f, c)),
      ),
    })),
    corners: [
      [0, 10],
      [10, 10],
      [10, 0],
      [0, 0],
    ],
    rows: 10,
    cols: 10,
    attribution: "",
    demo: true,
  };
}

// lon 0.5 → 9.5 along lat 5.5, 900 m in 20 minutes (45 m a minute)
const track: Track = {
  coords: [
    [0.5, 5.5],
    [9.5, 5.5],
  ],
  cum: [0, 900],
  total: 900,
  shadeEnds: [{ toM: 900, shade: 0 }],
};

test("dry ahead: nothing to say", () => {
  expect(
    rainAhead(
      radar(() => 0),
      track,
      1200,
      T0,
      0,
    ),
  ).toBeNull();
});

test("raining here and now", () => {
  expect(
    rainAhead(
      radar(() => 3),
      track,
      1200,
      T0,
      300,
    ),
  ).toEqual({
    inM: 0,
    inMin: 0,
  });
});

test("rain on the east half: how far and how long until we get there", () => {
  // from 90 m (2 minutes in): lon 5 is at 450 m, 8 minutes later
  const ahead = rainAhead(
    radar((_f, c) => (c >= 5 ? 3 : 0)),
    track,
    1200,
    T0,
    90,
  );
  expect(ahead).toEqual({ inM: 360, inMin: 8 });
});

test("rain coming over the route later: met when it arrives where we are then", () => {
  // everywhere from frame 3 (15 min after the departure); at 90 m we are 2 min in
  const ahead = rainAhead(
    radar((f) => (f >= 3 ? 3 : 0)),
    track,
    1200,
    T0,
    90,
  );
  expect(ahead?.inMin).toBe(13);
});
