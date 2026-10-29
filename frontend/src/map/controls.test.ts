import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import {
  is3d,
  localizeMapControls,
  mapControlLocale,
  toggledView,
  viewToggle,
} from "./controls";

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

test("tilted more than 10° counts as 3D, so the button never shows the wrong label", () => {
  expect(is3d(0)).toBe(false);
  expect(is3d(10)).toBe(false);
  expect(is3d(11)).toBe(true);
  expect(is3d(55)).toBe(true);
});

test("to 3D: tilt to 55°, and come close enough for buildings and trees; to 2D: flat", () => {
  expect(toggledView(0, 14)).toEqual({ pitch: 55, zoom: 16 });
  expect(toggledView(0, 15.5)).toEqual({ pitch: 55 });
  expect(toggledView(55, 17)).toEqual({ pitch: 0 }); // the bearing stays
  expect(toggledView(30, 12)).toEqual({ pitch: 0 });
});

test("the button names the view it switches to, and its name contains what it shows", () => {
  expect(viewToggle(false, "de")).toEqual({ text: "3D", name: "3D-Ansicht" });
  expect(viewToggle(true, "de")).toEqual({ text: "2D", name: "2D-Ansicht" });
  expect(viewToggle(true, "en")).toEqual({ text: "2D", name: "2D view" });
  // label in name (WCAG 2.5.3): "click 2D" works with voice control
  for (const in3d of [false, true])
    for (const lang of ["de", "en"] as const) {
      const { text, name } = viewToggle(in3d, lang);
      expect(name).toContain(text);
    }
});
