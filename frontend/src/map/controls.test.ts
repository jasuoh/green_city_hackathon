import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import { localizeMapControls, mapControlLocale } from "./controls";

// MapLibre ignores unknown locale keys silently, so a typo would leave its English text
const bundle = readFileSync(
  fileURLToPath(import.meta.resolve("maplibre-gl")),
  "utf8",
);

test("every key of the map locale is one MapLibre uses", () => {
  for (const lang of ["de", "en"] as const)
    for (const key of Object.keys(mapControlLocale(lang)))
      expect(bundle, key).toContain(`"${key}":`);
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
