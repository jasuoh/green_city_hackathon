import { useId } from "react";
import type { Language, RouteVariant } from "../api/types";
import { t } from "../i18n";
import { shadeSegments, stripRects, stripSummary } from "./shadeSegments";

// as MASTER.md: half shade is stripes of shade and sun, so it stands out on the card
const FILL = {
  shade: "var(--shadow)",
  sun: "var(--sun)",
} as const;

/** The cool & safe route from start to destination as a bar of shade, half shade and sun. */
export function ShadeStrip({
  variant,
  language,
  cover = false,
}: {
  variant: RouteVariant;
  language: Language;
  cover?: boolean; // in rain the shade is the cover overhead
}) {
  const pattern = useId(); // unique, so a second strip on the page cannot borrow a hidden one's
  const segments = shadeSegments(variant.geojson);
  const rects = stripRects(segments);
  if (!rects.length) return null;
  const summary = stripSummary(segments, variant.shade, language);
  return (
    <figure className="shade-strip">
      <figcaption>
        {t(language, cover ? "stripLabelCover" : "stripLabel")}
      </figcaption>
      <svg
        viewBox="0 0 100 4"
        preserveAspectRatio="none"
        role="img"
        aria-label={summary}
      >
        <defs>
          {/* in strip units (100 wide): a stripe pair per 1 %, so a short part still shows both */}
          <pattern
            id={pattern}
            width="1"
            height="4"
            patternUnits="userSpaceOnUse"
          >
            <rect width="0.5" height="4" fill="var(--shadow)" />
            <rect x="0.5" width="0.5" height="4" fill="var(--sun)" />
          </pattern>
        </defs>
        {rects.map((r) => (
          <rect
            key={r.key}
            x={r.x}
            width={r.width}
            height={4}
            fill={r.kind === "half" ? `url(#${pattern})` : FILL[r.kind]}
          />
        ))}
      </svg>
      <p className="strip-summary" aria-hidden="true">
        {summary}
      </p>
      <ul className="strip-legend" aria-hidden="true">
        <li>
          <span className="swatch shade" />
          {t(language, "stripShade")}
        </li>
        <li>
          <span className="swatch half" />
          {t(language, "stripHalf")}
        </li>
        <li>
          <span className="swatch sun" />
          {t(language, "stripSun")}
        </li>
      </ul>
    </figure>
  );
}
