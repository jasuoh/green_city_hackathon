import type { FeatureCollection } from "geojson";
import { expect, test, vi } from "vitest";
import { createLimiter, createTileLoader, tileOf, visibleTiles } from "./tiles";

test("tile of Marktplatz", () =>
  expect(tileOf(9.2193, 49.1417)).toEqual({ x: 1536, y: 12285 }));

test("tiles west and south of zero round down, as the backend does", () =>
  expect(tileOf(-0.001, -0.001)).toEqual({ x: -1, y: -1 }));

test("visible tiles are capped and nearest first", () => {
  const t = visibleTiles([9.2, 49.13, 9.24, 49.15], [9.2193, 49.1417], 10);
  expect(t).toHaveLength(10);
  expect(t[0]).toEqual({ x: 1536, y: 12285 });
});

test("all visible tiles when under the cap", () => {
  // 9.200..9.212 → x 1533..1535, 49.140..49.144 → y 12285..12286
  const t = visibleTiles([9.2, 49.14, 9.212, 49.144], [9.206, 49.142], 100);
  expect(t).toHaveLength(6);
  expect(new Set(t.map((k) => `${k.x}/${k.y}`)).size).toBe(6);
});

const square = (x: number): FeatureCollection => ({
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { x },
      geometry: { type: "Point", coordinates: [x, 0] },
    },
  ],
});

test("the loader merges tiles and fetches each tile and time only once", async () => {
  const fetchTile = vi.fn(async (x: number) => square(x));
  const load = createTileLoader((x, _y, _time, _signal) => fetchTile(x));
  const tiles = [
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ];
  const first = await load(tiles, "2026-07-15T15:00");
  expect(first.features.map((f) => f.properties?.x)).toEqual([1, 2]);
  await load(tiles, "2026-07-15T15:00");
  expect(fetchTile).toHaveBeenCalledTimes(2); // cached
  await load(tiles, "2026-07-15T16:00");
  expect(fetchTile).toHaveBeenCalledTimes(4); // new time, new tiles
});

test("a failed tile is left out and tried again next time", async () => {
  let fail = true;
  const load = createTileLoader(async (x) => {
    if (x === 2 && fail) throw new Error("502");
    return square(x);
  });
  const tiles = [
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ];
  expect((await load(tiles)).features).toHaveLength(1);
  fail = false;
  expect((await load(tiles)).features).toHaveLength(2);
});

test("an aborted load rejects with AbortError and caches nothing", async () => {
  const fetchTile = vi.fn(
    (_x: number, _y: number, _t: string | undefined, signal?: AbortSignal) =>
      new Promise<FeatureCollection>((_resolve, reject) =>
        signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        ),
      ),
  );
  const load = createTileLoader(fetchTile);
  const controller = new AbortController();
  const pending = load([{ x: 1, y: 0 }], undefined, controller.signal);
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  fetchTile.mockImplementation(async (x) => square(x));
  expect((await load([{ x: 1, y: 0 }])).features).toHaveLength(1);
});

// A task that resolves when its `finish` is called, and records when it started
function controlled(started: number[], id: number) {
  let finish!: () => void;
  let fail!: (e: Error) => void;
  const done = new Promise<number>((res, rej) => {
    finish = () => res(id);
    fail = rej;
  });
  return {
    task: () => {
      started.push(id);
      return done;
    },
    finish,
    fail,
  };
}

test("the limiter runs at most `max` tasks at once, the next one when a slot frees", async () => {
  const run = createLimiter(2);
  const started: number[] = [];
  const tasks = [1, 2, 3, 4].map((id) => controlled(started, id));
  const results = tasks.map((t) => run(t.task));
  await Promise.resolve();
  expect(started).toEqual([1, 2]);
  tasks[1].finish();
  await expect(results[1]).resolves.toBe(2);
  expect(started).toEqual([1, 2, 3]);
  tasks[0].fail(new Error("tile failed"));
  await expect(results[0]).rejects.toThrow("tile failed");
  expect(started).toEqual([1, 2, 3, 4]); // a failure frees its slot too
});

test("a queued task whose load was aborted never starts and frees no slot it never had", async () => {
  const run = createLimiter(1);
  const started: number[] = [];
  const first = controlled(started, 1);
  const stale = controlled(started, 2);
  const next = controlled(started, 3);
  const controller = new AbortController();
  run(first.task);
  const aborted = run(stale.task, controller.signal);
  const result = run(next.task);
  controller.abort();
  await expect(aborted).rejects.toMatchObject({ name: "AbortError" });
  first.finish();
  next.finish();
  await expect(result).resolves.toBe(3);
  expect(started).toEqual([1, 3]);
});

test("a task that throws before it returns a promise still frees its slot", async () => {
  const run = createLimiter(1);
  const broken = run<number>(() => {
    throw new Error("broken");
  });
  await expect(broken).rejects.toThrow("broken");
  await expect(run(async () => 2)).resolves.toBe(2);
});
