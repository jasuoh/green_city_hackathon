// The cool route as a strip of shade, half shade and sun from start to destination.
import type { Language, RouteVariant } from "../api/types";
import { formatShare } from "../format";
import { t } from "../i18n";

export type ShadeKind = "shade" | "half" | "sun";
export type Segment = { kind: ShadeKind; fromM: number; toM: number };

const SHADE_MIN = 0.7; // from here on an edge counts as shade
const SUN_BELOW = 0.3; // below this an edge counts as sun (as the map's sunny parts)
const EARTH_M = 6371008.8;

export function kindOf(shade: number): ShadeKind {
  if (shade >= SHADE_MIN) return "shade";
  if (shade < SUN_BELOW) return "sun";
  return "half";
}

/** Length of a lon/lat line in metres (equirectangular, fine for a city). */
function lengthM(coords: number[][]): number {
  let m = 0;
  for (let i = 1; i < coords.length; i++) {
    const [lon0, lat0] = coords[i - 1];
    const [lon1, lat1] = coords[i];
    const k = Math.cos((((lat0 + lat1) / 2) * Math.PI) / 180);
    const dx = (((lon1 - lon0) * Math.PI) / 180) * k;
    const dy = ((lat1 - lat0) * Math.PI) / 180;
    m += Math.hypot(dx, dy) * EARTH_M;
  }
  return m;
}

/** Segments along the route; neighbouring edges of one kind are merged. */
export function shadeSegments(fc: RouteVariant["geojson"]): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  for (const f of fc.features) {
    const len = lengthM(f.geometry.coordinates);
    if (len <= 0) continue; // a zero-length edge would add an invisible segment
    const kind = kindOf(f.properties.shade);
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.toM = at + len;
    else out.push({ kind, fromM: at, toM: at + len });
    at += len;
  }
  return out;
}

/** The strip's rects in percent of the route; half shade last, so its border is not covered. */
export function stripRects(
  segments: Segment[],
): { kind: ShadeKind; key: number; x: number; width: number }[] {
  const total = segments.length ? segments[segments.length - 1].toM : 0;
  if (total <= 0) return [];
  const rects = segments.map((s) => ({
    kind: s.kind,
    key: s.fromM,
    x: (s.fromM / total) * 100,
    width: ((s.toM - s.fromM) / total) * 100,
  }));
  return [
    ...rects.filter((r) => r.kind !== "half"),
    ...rects.filter((r) => r.kind === "half"),
  ];
}

/** Text for screen readers and the strip's caption: "56 % Schatten, 3 sonnige Abschnitte". */
export function stripSummary(
  segments: Segment[],
  share: number,
  lang: Language,
): string {
  const n = segments.filter((s) => s.kind === "sun").length;
  const key = n === 0 ? "stripNone" : n === 1 ? "stripOne" : "stripMany";
  return t(lang, key)
    .replace("{share}", formatShare(share, lang))
    .replace("{n}", String(n));
}
