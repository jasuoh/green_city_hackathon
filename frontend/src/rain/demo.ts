import { slotIndex, timeSlots } from "../planner/timeSlots";

/** `?rain=demo` in the address: the app shows the made-up rain front (it did not rain while we built it). */
export function isRainDemo(): boolean {
  return (
    new URLSearchParams(globalThis.location?.search ?? "").get("rain") ===
    "demo"
  );
}

/** The slider time the rain demo starts at: the next quarter hour in Heilbronn (06:00–21:00). */
export function nextSlot(now = Date.now()): string {
  const [h, m] = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(now)
    .split(":")
    .map(Number);
  const up = Math.ceil((h * 60 + m) / 15) * 15;
  const hhmm = `${String(Math.floor(up / 60)).padStart(2, "0")}:${String(up % 60).padStart(2, "0")}`;
  return timeSlots()[slotIndex(hhmm)];
}
