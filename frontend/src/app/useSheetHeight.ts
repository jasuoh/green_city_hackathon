import { type RefObject, useEffect } from "react";

/** Publishes the element's height as `--planner-sheet`, so the attribution sits above the sheet. */
export function useSheetHeight(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() =>
      root.style.setProperty("--planner-sheet", `${el.offsetHeight}px`),
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--planner-sheet");
    };
  }, [ref]);
}
