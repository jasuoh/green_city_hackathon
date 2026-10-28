import { expect, test } from "vitest";
import { localizeMapControls, mapControlLocale } from "./controls";

test("the initial map locale uses the same actions as a language switch", () => {
  expect(mapControlLocale("de")).toMatchObject({
    "NavigationControl.ZoomIn": "Vergrößern",
    "AttributionControl.ToggleAttribution": "Quellenangaben ein-/ausblenden",
    "Map.Title": "Karte",
  });
});

test("switching language updates existing controls without replacing them", () => {
  const attributes = new Map<string, string>([["data-existing", "kept"]]);
  const control = {
    setAttribute: (key: string, value: string) => attributes.set(key, value),
  };
  // Only the zoom control exists: layers and the other controls may still be loading.
  const container = {
    querySelector: (selector: string) =>
      selector === ".maplibregl-ctrl-zoom-in" ? control : null,
  } as unknown as ParentNode;

  localizeMapControls(container, "de");
  expect(attributes.get("title")).toBe("Vergrößern");
  expect(attributes.get("aria-label")).toBe("Vergrößern");
  localizeMapControls(container, "en");
  expect(attributes.get("title")).toBe("Zoom in");
  expect(attributes.get("aria-label")).toBe("Zoom in");
  expect(attributes.get("data-existing")).toBe("kept");
});
