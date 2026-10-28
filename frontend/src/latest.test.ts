import { expect, test } from "vitest";
import { latest, STALE } from "./latest";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("test_latest_request_wins", async () => {
  const guard = latest<string>();
  const first = deferred<string>();
  const second = deferred<string>();
  const a = guard(first.promise);
  const b = guard(second.promise);
  second.resolve("new");
  first.resolve("old");
  expect(await b).toBe("new");
  expect(await a).toBe(STALE);
});

test("an older request that fails is stale, the newest one's error comes through", async () => {
  const guard = latest<string>();
  const first = deferred<string>();
  const second = deferred<string>();
  const a = guard(first.promise);
  const b = guard(second.promise);
  first.reject(new Error("old"));
  second.reject(new Error("new"));
  expect(await a).toBe(STALE);
  await expect(b).rejects.toThrow("new");
});

test("a single request keeps its value", async () => {
  expect(await latest<number>()(Promise.resolve(7))).toBe(7);
});
