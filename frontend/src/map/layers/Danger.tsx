import { useMemo } from "react";
import { useTileLayer } from "../useTileLayer";
import { dangerPaint, readDataColors } from "./style";
import { useMapLayer } from "./useMapLayer";

type Props = { visible: boolean; theme: "light" | "dark" };

/** ATRAI danger spots (bike) from /api/danger, from zoom 15. */
export function Danger({ visible, theme }: Props) {
  useTileLayer("danger", { sourceId: "danger", minZoom: 15, max: 100 });
  const paint = useMemo(() => dangerPaint(readDataColors(theme)), [theme]);
  useMapLayer({ id: "danger", type: "line", source: "danger", paint }, visible);
  return null;
}
