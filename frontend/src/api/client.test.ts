import { afterEach, expect, test, vi } from "vitest";
import {
  ApiError,
  fetchDirections,
  fetchGreen,
  fetchPlaces,
  fetchRoute,
  fetchTile,
  searchPlaces,
} from "./client";
import type { RouteResponse, RouteVariant } from "./types";

/** Replaces fetch with one canned response and records the call. */
function stubFetch(status: number, body: unknown) {
  const fetch = vi.fn(
    async (_url: string, _init?: RequestInit) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetch);
  return {
    url: () => fetch.mock.calls[0][0],
    init: () => fetch.mock.calls[0][1],
  };
}

afterEach(() => vi.unstubAllGlobals());

const variant: RouteVariant = {
  geojson: { type: "FeatureCollection", features: [] },
  length_m: 2650.3,
  time_s: 1908.2,
  shade: 0.486,
  danger: null,
  measured_share: null,
};
const routeFixture: RouteResponse = {
  time: "2026-07-15T15:00",
  mode: "walk",
  season: "summer",
  sun: { elevation: 57.0, azimuth: 233.4 },
  fastest: variant,
  cool_safe: variant,
};
const q = {
  from: [9.2073, 49.1425] as [number, number],
  to: [9.2372, 49.1497] as [number, number],
  time: "2026-07-15T15:00",
  season: "summer" as const,
  mode: "walk" as const,
};

test("fetchRoute builds the query the backend expects", async () => {
  const fetch = stubFetch(200, routeFixture);
  const route = await fetchRoute(q);
  expect(fetch.url()).toBe(
    "/api/route?from=9.2073%2C49.1425&to=9.2372%2C49.1497&time=2026-07-15T15%3A00&season=summer&mode=walk&w_heat=1&w_danger=1.5&w_pm=0.5&w_rough=0.5",
  );
  expect(route.cool_safe.shade).toBe(0.486);
});

test("fetchRoute sends custom weights and the abort signal", async () => {
  const fetch = stubFetch(200, routeFixture);
  const signal = new AbortController().signal;
  await fetchRoute(
    {
      ...q,
      mode: "bike",
      weights: { w_heat: 2, w_danger: 0, w_pm: 0.25, w_rough: 3 },
    },
    signal,
  );
  expect(fetch.url()).toContain(
    "mode=bike&w_heat=2&w_danger=0&w_pm=0.25&w_rough=3",
  );
  expect(fetch.init()?.signal).toBe(signal);
});

test("an error response becomes ApiError with status and detail", async () => {
  stubFetch(422, {
    detail: "(9.26000, 49.17500) is more than 300 m from the bike network",
  });
  const error = await fetchRoute(q).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({
    status: 422,
    detail: expect.stringContaining("300 m"),
  });
});

test("an error without a JSON body still becomes ApiError", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response("<html>Bad Gateway</html>", {
          status: 502,
          statusText: "Bad Gateway",
        }),
    ),
  );
  await expect(searchPlaces("Marktplatz")).rejects.toMatchObject({
    status: 502,
    detail: "Bad Gateway",
  });
});

test("searchPlaces asks the geocoder with the encoded query", async () => {
  const fetch = stubFetch(200, [
    { label: "Programmierschule 42, Weipertstraße", lon: 9.2155, lat: 49.1515 },
  ]);
  const places = await searchPlaces("Weipertstraße 8", "en");
  expect(fetch.url()).toBe("/api/geocode?q=Weipertstra%C3%9Fe+8&lang=en");
  expect(places[0].lon).toBe(9.2155);
});

test("fetchDirections posts coords, mode and language", async () => {
  const fetch = stubFetch(200, {
    maneuvers: [{ instruction: "Turn left.", length_m: 120 }],
    source: "Valhalla (FOSSGIS)",
  });
  const coords: [number, number][] = [
    [9.2073, 49.1425],
    [9.21, 49.143],
  ];
  const d = await fetchDirections(coords, "bike", "en");
  expect(fetch.url()).toBe("/api/directions");
  expect(fetch.init()?.method).toBe("POST");
  expect(JSON.parse(fetch.init()?.body as string)).toEqual({
    coords,
    mode: "bike",
    language: "en",
  });
  expect(d.maneuvers[0].length_m).toBe(120);
});

test("fetchTile wraps a shadow Feature, null geometry gives an empty collection", async () => {
  const square = {
    type: "Polygon",
    coordinates: [
      [
        [9.216, 49.14],
        [9.222, 49.14],
        [9.222, 49.144],
        [9.216, 49.14],
      ],
    ],
  };
  let fetch = stubFetch(200, {
    type: "Feature",
    properties: { time: "2026-07-15T15:00" },
    geometry: square,
  });
  const shadow = await fetchTile("shadows", 1536, 12285, "2026-07-15T15:00");
  expect(fetch.url()).toBe("/api/shadows/1536/12285?time=2026-07-15T15%3A00");
  expect(shadow.type).toBe("FeatureCollection");
  expect(shadow.features).toHaveLength(1);

  vi.unstubAllGlobals();
  fetch = stubFetch(200, { type: "Feature", properties: {}, geometry: null });
  const none = await fetchTile("shadows", 1536, 12285, "2026-07-15T23:00");
  expect(none).toEqual({ type: "FeatureCollection", features: [] });
});

test("fetchTile passes other layers through unchanged", async () => {
  const collection = { type: "FeatureCollection", features: [] };
  const fetch = stubFetch(200, collection);
  expect(await fetchTile("buildings", 1536, 12285)).toEqual(collection);
  expect(fetch.url()).toBe("/api/buildings/1536/12285");
});

test("fetchPlaces lists the important places", async () => {
  const fetch = stubFetch(200, [
    {
      id: "hbf",
      name: { de: "Hauptbahnhof", en: "Main station" },
      category: "transport",
      lon: 9.20726,
      lat: 49.14246,
    },
  ]);
  const places = await fetchPlaces();
  expect(fetch.url()).toBe("/api/places");
  expect(places[0].name.en).toBe("Main station");
});

test("fetchGreen loads the whole city's green areas and water at once", async () => {
  const fc = { type: "FeatureCollection", features: [] };
  const fetch = stubFetch(200, fc);
  expect(await fetchGreen()).toEqual(fc);
  expect(fetch.url()).toBe("/api/green");
});
