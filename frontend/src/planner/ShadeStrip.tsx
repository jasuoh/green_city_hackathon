import type { Language, RouteVariant } from "../api/types";
import { t } from "../i18n";
import { shadeSegments, stripRects, stripSummary } from "./shadeSegments";

// as MASTER.md: half shade is stripes of shade and sun, so it stands out on the card
const FILL = {
  shade: "var(--shadow)",
  half: "url(#strip-half)",
  sun: "var(--sun)",
} as const;

/** The cool & safe route from start to destination as a bar of shade, half shade and sun. */
export function ShadeStrip({
  variant,
  language,
}: {
  variant: RouteVariant;
  language: Language;
}) {
  const segments = shadeSegments(variant.geojson);
  const rects = stripRects(segments);
  if (!rects.length) return null;
  const summary = stripSummary(segments, variant.shade, language);
  return (
    <figure className="shade-strip">
      <figcaption>{t(language, "stripLabel")}</figcaption>
      <svg
        viewBox="0 0 100 4"
        preserveAspectRatio="none"
        role="img"
        aria-label={summary}
      >
        <defs>
          {/* in strip units: 100 wide, so a stripe pair is about 1/50 of the strip */}
          <pattern
            id="strip-half"
            width="2"
            height="4"
            patternUnits="userSpaceOnUse"
          >
            <rect width="1" height="4" fill="var(--shadow)" />
            <rect x="1" width="1" height="4" fill="var(--sun)" />
          </pattern>
        </defs>
        {rects.map((r) => (
          <rect
            key={r.key}
            x={r.x}
            width={r.width}
            height={4}
            fill={FILL[r.kind]}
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
