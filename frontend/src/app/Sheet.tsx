import { useRef } from "react";
import type { Language } from "../api/types";
import { t } from "../i18n";
import { afterSwipe } from "./sheetGesture";

type Props = {
  open: boolean;
  onChange: (open: boolean) => void;
  controls: string; // the id of the sheet
  language: Language;
};

/** The handle of the planner's bottom sheet on phones (hidden on wide screens): tap or swipe. */
export function SheetToggle({ open, onChange, controls, language }: Props) {
  const startY = useRef<number | null>(null);
  const swiped = useRef(false);
  return (
    <button
      type="button"
      className="sheet-toggle"
      aria-expanded={open}
      aria-controls={controls}
      onPointerDown={(e) => {
        startY.current = e.clientY;
        swiped.current = false;
        // the pointer up still comes here when the finger ends on the map
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => {
        if (startY.current === null) return;
        const next = afterSwipe(e.clientY - startY.current);
        startY.current = null;
        if (next === null) return;
        // the click that follows the pointer up is part of the swipe
        swiped.current = true;
        onChange(next);
      }}
      onClick={(e) => {
        // detail 0: Enter or Space, never part of a swipe
        if (e.detail !== 0 && swiped.current) swiped.current = false;
        else onChange(!open);
      }}
    >
      <span className="sheet-handle" aria-hidden="true" />
      {t(language, open ? "sheetLess" : "sheetMore")}
    </button>
  );
}
