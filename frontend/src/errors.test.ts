import { expect, test } from "vitest";
import { ApiError } from "./api/client";
import { messageFor } from "./errors";

const tooFar = new ApiError(
  422,
  "(9.21470, 49.14310) is more than 300 m from the bike network",
);

test("test_maps_422_to_message: a point far from any path", () => {
  expect(messageFor(tooFar, "de")).toBe(
    "Dieser Punkt ist mehr als 300 m von einem Weg entfernt. Bitte näher an einer Straße wählen.",
  );
  expect(messageFor(tooFar, "en")).toBe(
    "This point is more than 300 m from a path. Please choose one closer to a street.",
  );
});

test("another 422 is not called too far", () => {
  const bad = new ApiError(
    422,
    "time must be local time like 2026-07-15T15:00",
  );
  expect(messageFor(bad, "en")).toBe(messageFor(new Error("x"), "en"));
});

test("404: no connection", () => {
  const e = new ApiError(
    404,
    "no bike connection between start and destination",
  );
  expect(messageFor(e, "de")).toBe("Keine Verbindung gefunden");
  expect(messageFor(e, "en")).toBe("No connection found");
});

test("503: data not loaded yet", () => {
  const e = new ApiError(503, "shade data missing");
  expect(messageFor(e, "de")).toBe("Daten werden geladen, bitte später erneut");
  expect(messageFor(e, "en")).toBe(
    "Data not available yet, please try again later",
  );
});

test("test_maps_502_to_message: directions not available", () => {
  const e = new ApiError(502, "Valhalla is slow or down");
  expect(messageFor(e, "de")).toBe(
    "Abbiegehinweise gerade nicht verfügbar. Die Route selbst ist davon unabhängig.",
  );
  expect(messageFor(e, "en")).toBe(
    "Turn-by-turn directions are not available right now. The route itself is not affected.",
  );
});

test("anything else: a generic message, never the raw error", () => {
  for (const e of [
    new ApiError(500, "Traceback …"),
    new TypeError("fetch failed"),
    "x",
  ]) {
    expect(messageFor(e, "de")).toBe(
      "Etwas ist schiefgelaufen. Bitte erneut versuchen.",
    );
    expect(messageFor(e, "en")).toBe("Something went wrong. Please try again.");
  }
});
