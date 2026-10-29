import { expect, test } from "vitest";
import { qrPath } from "./qr";

const link =
  "https://example.org/?from=9.20726%2C49.14246&fromName=Hauptbahnhof&to=9.24219%2C49.14128&toName=Pf%C3%BChlpark&mode=walk&date=2026-10-29&time=15%3A00&lang=de";

test("qrPath draws a square code with the three finder corners", () => {
  const { size, d } = qrPath(link)!;
  expect(size).toBeGreaterThanOrEqual(21);
  expect((size - 17) % 4).toBe(0); // QR versions grow by 4 modules
  // the top left module of each finder pattern is dark
  for (const [c, r] of [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ])
    expect(d).toContain(`M${c} ${r}h1v1h-1z`);
});

test("the same link gives the same code", () => {
  expect(qrPath(link)).toEqual(qrPath(link));
});

test("a text too long for any QR code gives null, not an error", () => {
  expect(qrPath("x".repeat(3000))).toBeNull();
});
