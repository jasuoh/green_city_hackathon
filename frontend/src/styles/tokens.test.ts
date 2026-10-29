/// <reference types="node" />
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Read from disk: Vitest empties imported CSS, even with ?raw.
const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

/** The custom properties of one CSS block, e.g. ":root" or '[data-theme="dark"]'. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} block`).toBeGreaterThanOrEqual(0);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [
      m[1],
      m[2],
    ]),
  );
}

/** WCAG 2 contrast ratio of two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_PAIRS: [string, string][] = [
  ["ink", "surface"],
  ["ink", "ground"],
  ["muted", "surface"],
  ["muted", "ground"],
  ["accent", "surface"],
  ["on-ink", "ink"], // text on the primary (ink) button
  ["map-control-ink", "map-control"], // text on MapLibre's white buttons, both themes
];
const NAMES = [
  "ground",
  "surface",
  "ink",
  "on-ink",
  "muted",
  "line",
  "accent",
  "route-cool",
  "route-fast",
  "sun",
  "shadow",
  "danger",
  "green-area",
  "tree",
  "building-low",
  "building-high",
];

for (const [theme, selector] of [
  ["light", '[data-theme="light"]'],
  ["dark", '[data-theme="dark"]'],
] as const) {
  test(`${theme}: every token is defined`, () => {
    expect(Object.keys(tokens(selector))).toEqual(
      expect.arrayContaining(NAMES),
    );
  });

  test(`${theme}: every text pair has at least 4.5:1 contrast`, () => {
    const t = tokens(selector);
    for (const [fg, bg] of TEXT_PAIRS) {
      expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });
}
