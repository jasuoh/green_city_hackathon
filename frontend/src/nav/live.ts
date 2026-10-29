// Walking for real (#65): when to compute a new route from where you are, and the live time.

export const REROUTE_PAUSE = 20_000; // ms: at least this long between two new routes
export const OFF_TWICE = 2; // positions off the route in a row before a new route
export const TICK_MS = 60_000; // the live time moves on every minute

/** Off the route `offCount` times in a row, and the last new route `REROUTE_PAUSE` ago. */
export function shouldReroute(
  offCount: number,
  lastRerouteMs: number,
  nowMs: number,
): boolean {
  return offCount >= OFF_TWICE && nowMs - lastRerouteMs >= REROUTE_PAUSE;
}

const berlin = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Now in Heilbronn, the minutes rounded down to 5, so the shadow tiles stay cached. */
export function liveSlot(now: Date): { date: string; time: string } {
  const part = Object.fromEntries(
    berlin.formatToParts(now).map((p) => [p.type, p.value]),
  );
  const minute = String(Math.floor(Number(part.minute) / 5) * 5).padStart(
    2,
    "0",
  );
  return {
    date: `${part.year}-${part.month}-${part.day}`,
    time: `${part.hour}:${minute}`,
  };
}
