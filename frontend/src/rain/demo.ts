/** `?rain=demo` in the address: the app shows the made-up rain front (it did not rain while we built it). */
export function isRainDemo(): boolean {
  return (
    new URLSearchParams(globalThis.location?.search ?? "").get("rain") ===
    "demo"
  );
}
