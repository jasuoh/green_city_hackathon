import { useEffect } from "react";
import { fetchRadar } from "../api/client";
import { useApp } from "../app/state";
import { isRainDemo } from "./demo";

const REFRESH_MS = 5 * 60_000; // the radar gets a new frame every 5 minutes

/** Loads the rain nowcast into the app state, and again every 5 minutes. */
export function useRadar(): void {
  const { dispatch } = useApp();
  useEffect(() => {
    const demo = isRainDemo();
    let controller = new AbortController();
    const load = () => {
      controller.abort();
      controller = new AbortController();
      // 502 or no network: the rain stays hidden (or the last frames stay), the rest works
      fetchRadar(demo, controller.signal).then(
        (radar) => dispatch({ type: "setRadar", radar }),
        () => {},
      );
    };
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [dispatch]);
}
