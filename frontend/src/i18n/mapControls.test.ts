import { expect, test } from "vitest";
import { de } from "./de";
import { en } from "./en";

test("German map controls describe zoom, rotation and attribution", () => {
  expect(de).toMatchObject({
    mapLabel: "Karte",
    mapZoomIn: "Vergrößern",
    mapZoomOut: "Verkleinern",
    mapResetBearing: "Ziehen zum Drehen, klicken für Norden",
    mapToggleAttribution: "Quellenangaben ein-/ausblenden",
  });
});

test("English map controls keep the same actions available", () => {
  expect(en).toMatchObject({
    mapLabel: "Map",
    mapZoomIn: "Zoom in",
    mapZoomOut: "Zoom out",
    mapResetBearing: "Drag to rotate map, click to reset north",
    mapToggleAttribution: "Toggle attribution",
  });
});
