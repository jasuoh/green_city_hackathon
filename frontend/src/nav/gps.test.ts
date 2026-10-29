import { expect, test, vi } from "vitest";
import { canUseGps, GPS_OPTIONS, watchGps } from "./gps";

/** A fake navigator.geolocation that hands out the callbacks of the one watch. */
function fakeGeo() {
  const calls: {
    ok: PositionCallback;
    fail: PositionErrorCallback;
    options?: PositionOptions;
  }[] = [];
  const geo = {
    watchPosition: vi.fn(
      (
        ok: PositionCallback,
        fail: PositionErrorCallback,
        options?: PositionOptions,
      ) => {
        calls.push({ ok, fail, options });
        return 7;
      },
    ),
    clearWatch: vi.fn(),
  };
  return { geo: geo as unknown as Geolocation, raw: geo, calls };
}

const at = (lon: number, lat: number) =>
  ({ coords: { longitude: lon, latitude: lat } }) as GeolocationPosition;
const error = (code: number) => ({ code }) as GeolocationPositionError;

test("positions arrive as [lon, lat] with the options of the issue", () => {
  const { geo, calls } = fakeGeo();
  const seen: [number, number][] = [];
  watchGps(
    geo,
    (p) => seen.push(p),
    () => {},
  );
  expect(calls[0].options).toEqual(GPS_OPTIONS);
  expect(GPS_OPTIONS).toEqual({
    enableHighAccuracy: true,
    maximumAge: 2000,
    timeout: 20000,
  });
  calls[0].ok(at(9.22, 49.14));
  expect(seen).toEqual([[9.22, 49.14]]);
});

test("a denied permission is 'denied'; a timeout or no signal is only 'weak'", () => {
  const { geo, calls } = fakeGeo();
  const problems: string[] = [];
  watchGps(
    geo,
    () => {},
    (p) => problems.push(p),
  );
  calls[0].fail(error(3)); // timeout
  calls[0].fail(error(2)); // position unavailable
  calls[0].fail(error(1)); // permission denied
  expect(problems).toEqual(["weak", "weak", "denied"]);
});

test("stopping clears the watch", () => {
  const { geo, raw } = fakeGeo();
  const stop = watchGps(
    geo,
    () => {},
    () => {},
  );
  stop();
  expect(raw.clearWatch).toHaveBeenCalledWith(7);
});

test("GPS needs a secure page and the geolocation API", () => {
  expect(canUseGps({ isSecureContext: true, geolocation: {} })).toBe(true);
  expect(canUseGps({ isSecureContext: false, geolocation: {} })).toBe(false);
  expect(canUseGps({ isSecureContext: true, geolocation: undefined })).toBe(
    false,
  );
});
