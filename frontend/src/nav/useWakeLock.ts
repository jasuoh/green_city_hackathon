import { useEffect } from "react";

/**
 * Keeps the screen on while `active` (the phone would stop the GPS otherwise), asked again when
 * the page becomes visible; released when `active` ends. Browsers without it just let it sleep.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const request = () =>
      navigator.wakeLock.request("screen").then(
        (l) => {
          if (done) void l.release();
          else lock = l;
        },
        () => {}, // refused (battery saver) or not allowed here
      );
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      done = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [active]);
}
