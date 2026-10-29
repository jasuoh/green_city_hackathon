import { expect, test } from "vitest";
import type { WeatherDay, WeatherHour } from "../api/types";
import {
  noWeatherText,
  type Weather,
  weatherAt,
  weatherLineState,
  weatherText,
} from "./weatherText";

const dry: Weather = {
  time: "15:00",
  cloud_cover: 20,
  precipitation_mm: 0,
  precipitation_probability: 10,
  rain_from: null,
  source: "Bright Sky (brightsky.dev)",
};

test("rain at the chosen time", () => {
  const w = { ...dry, precipitation_mm: 0.4 };
  expect(weatherText(w, "de")).toBe(
    "Regen erwartet – Schutz zählt jetzt mehr als Schatten",
  );
  expect(weatherText(w, "en")).toBe(
    "Rain expected – cover matters more than shade now",
  );
  // a high probability counts too, even with no amount yet
  expect(weatherText({ ...dry, precipitation_probability: 50 }, "en")).toMatch(
    /^Rain expected/,
  );
});

test("rain later", () => {
  const w = { ...dry, rain_from: "18:00" };
  expect(weatherText(w, "de")).toBe("Regen ab 18:00 Uhr");
  expect(weatherText(w, "en")).toBe("Rain from 6:00 pm");
  expect(weatherText({ ...dry, rain_from: "00:00" }, "en")).toBe(
    "Rain from 12:00 am",
  );
});

test("overcast", () => {
  const w = { ...dry, cloud_cover: 80 };
  expect(weatherText(w, "de")).toBe("Bedeckt – wenig direkte Sonne");
  expect(weatherText(w, "en")).toBe("Overcast – little direct sun");
});

test("sunny with the cloud share", () => {
  expect(weatherText({ ...dry, cloud_cover: 23.4 }, "de")).toBe(
    "Sonnig, 23 % Wolken",
  );
  expect(weatherText({ ...dry, cloud_cover: 23.4 }, "en")).toBe(
    "Sunny, 23% cloud",
  );
});

test("at night there is no sun to speak of", () => {
  expect(weatherText(dry, "de", true)).toBe("Klar, 20 % Wolken");
  expect(weatherText(dry, "en", true)).toBe("Clear, 20% cloud");
  expect(weatherText({ ...dry, cloud_cover: 90 }, "en", true)).toBe("Overcast");
});

test("measured hours without a probability still work", () => {
  expect(weatherText({ ...dry, precipitation_probability: null }, "en")).toBe(
    "Sunny, 20% cloud",
  );
});

test("nothing to say without clouds or rain data", () => {
  expect(
    weatherText(
      {
        ...dry,
        cloud_cover: null,
        precipitation_mm: null,
        precipitation_probability: null,
      },
      "en",
    ),
  ).toBeNull();
});

function hour(time: string, extra: Partial<WeatherHour> = {}): WeatherHour {
  return {
    time,
    timestamp: `2026-10-28T${time}:00+01:00`,
    temperature_c: 12,
    cloud_cover: 20,
    precipitation_mm: 0,
    precipitation_probability: 10,
    sunshine_min: 30,
    wind_speed_kmh: 8,
    wind_direction: 200,
    condition: "dry",
    icon: "partly-cloudy-day",
    observed: false,
    ...extra,
  };
}

const day = (hours: WeatherHour[]): WeatherDay => ({
  date: "2026-10-28",
  source: "Bright Sky (brightsky.dev)",
  attribution: "Datenbasis: Deutscher Wetterdienst (via Bright Sky)",
  hours,
});

test("weatherAt takes the hour the chosen time falls in", () => {
  const d = day([
    hour("14:00", { cloud_cover: 5 }),
    hour("15:00", { cloud_cover: 60 }),
  ]);
  expect(weatherAt(d, "15:45")).toMatchObject({
    time: "15:00",
    cloud_cover: 60,
  });
  expect(weatherAt(d, "14:00")?.cloud_cover).toBe(5);
  expect(weatherAt(d, "09:30")).toBeNull();
});

// Bright Sky: rain and its probability cover the hour *before* the timestamp
const rainAt = (t: string) =>
  hour(t, { precipitation_mm: 1.2, precipitation_probability: 80 });

test("weatherAt reads the rain of the chosen hour from the next record", () => {
  // dry 14–15 (record 15:00), rain 15–16 (record 16:00)
  const d = day([hour("15:00", { cloud_cover: 30 }), rainAt("16:00")]);
  const w = weatherAt(d, "15:45");
  expect(w).toMatchObject({ time: "15:00", cloud_cover: 30, rain_from: null });
  expect(weatherText(w!, "en")).toMatch(/^Rain expected/);
  // rain that ended at 15:00 does not count for 15:xx
  const ended = day([rainAt("15:00"), hour("16:00")]);
  expect(weatherText(weatherAt(ended, "15:00")!, "en")).toBe(
    "Sunny, 20% cloud",
  );
});

test("weatherAt reports when the rain starts, up to three hours ahead", () => {
  // rain from 17:00 to 18:00 is in the 18:00 record
  const d = day([hour("15:00"), hour("16:00"), hour("17:00"), rainAt("18:00")]);
  expect(weatherAt(d, "15:10")?.rain_from).toBe("17:00");
  // already raining in the chosen hour: no "rain from"
  expect(weatherAt(d, "17:00")?.rain_from).toBeNull();
  // the boundary: rain starting exactly three hours after the chosen hour counts …
  const at19 = day([
    hour("16:00"),
    hour("17:00"),
    hour("18:00"),
    hour("19:00"),
    rainAt("20:00"),
  ]);
  expect(weatherAt(at19, "16:59")?.rain_from).toBe("19:00");
  // … rain starting four hours after it does not
  const at20 = day([
    hour("16:00"),
    hour("17:00"),
    hour("18:00"),
    hour("19:00"),
    hour("20:00"),
    rainAt("21:00"),
  ]);
  expect(weatherAt(at20, "16:00")?.rain_from).toBeNull();
});

test("the weather line: the day's weather, a note for a day without data, else nothing", () => {
  const day = (date: string): WeatherDay => ({
    date,
    source: "Bright Sky (brightsky.dev)",
    attribution: "",
    hours: [],
  });
  // loaded for the chosen date
  expect(weatherLineState(day("2026-10-29"), null, "2026-10-29")).toBe(
    "weather",
  );
  // a 404 for the chosen date
  expect(weatherLineState(null, "2026-11-20", "2026-11-20")).toBe("none");
  // a 404 for an earlier date does not stick to the next one, which is still loading
  expect(weatherLineState(null, "2026-11-20", "2026-11-21")).toBe("hidden");
  // back to the day without data while another day is loaded: the note, not the other weather
  expect(weatherLineState(day("2026-10-29"), "2026-11-20", "2026-11-20")).toBe(
    "none",
  );
  // failed otherwise (502, offline): nothing
  expect(weatherLineState(null, null, "2026-10-29")).toBe("hidden");
});

test("no data: the forecast's reach only for a day ahead; a past day just has none", () => {
  expect(noWeatherText("2026-11-20", "2026-10-29", "de")).toBe(
    "Keine Wettervorhersage für diesen Tag (nur bis 10 Tage voraus)",
  );
  expect(noWeatherText("2026-03-02", "2026-10-29", "en")).toBe(
    "No weather data for this day",
  );
});
