import type { Language, RouteVariant } from "../api/types";
import { t } from "../i18n";
import { shadeSegments, stripRects, stripSummary } from "./shadeSegments";

// as MASTER.md: half shade is --ground with a --line border
const FILL = {
  shade: "var(--shadow)",
  half: "var(--ground)",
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
        {rects.map((r) => (
          <rect
            key={r.key}
            x={r.x}
            width={r.width}
            // half shade is inset so its border stays inside the strip
            y={r.kind === "half" ? 0.5 : 0}
            height={r.kind === "half" ? 3 : 4}
            fill={FILL[r.kind]}
            stroke={r.kind === "half" ? "var(--line)" : undefined}
            vectorEffect="non-scaling-stroke"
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
