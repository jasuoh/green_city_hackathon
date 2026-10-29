import { expect, test } from "vitest";
import { de } from "./de";
import { en } from "./en";
import { t } from "./index";

test("German and English have the same keys", () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort());
});

test("no text is empty", () => {
  for (const messages of [de, en])
    for (const [key, value] of Object.entries(messages))
      expect(value.trim(), key).not.toBe("");
});

test("t picks the language", () => {
  expect(t("de", "themeLight")).toBe("Hell");
  expect(t("en", "themeLight")).toBe("Light");
});

test("the start screen says in one line what the app does, promising safety only by bike", () => {
  expect(de.introLine).toMatch(/schnellste.*kühlere.*mit dem Rad sicherere/i);
  expect(en.introLine).toMatch(/fastest.*cooler.*safer by bike/i);
  expect(de.dangerNeedsBike).toMatch(/Radroute/);
  expect(en.dangerNeedsBike).toMatch(/bike route/);
});
