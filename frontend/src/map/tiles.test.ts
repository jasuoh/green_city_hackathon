import type { FeatureCollection } from "geojson";
import { expect, test, vi } from "vitest";
import { createTileLoader, tileOf, visibleTiles } from "./tiles";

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
