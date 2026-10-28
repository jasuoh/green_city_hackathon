import type { Language, RouteVariant } from "../api/types";
import { t } from "../i18n";
import { shadeSegments, stripSummary } from "./shadeSegments";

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
}: {
  variant: RouteVariant;
  language: Language;
}) {
  const segments = shadeSegments(variant.geojson);
  const total = segments.length ? segments[segments.length - 1].toM : 0;
  if (total <= 0) return null;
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
        {segments.map((s) => (
          <rect
            key={s.fromM}
            x={(s.fromM / total) * 100}
            width={((s.toM - s.fromM) / total) * 100}
            y={0}
            height={4}
            fill={FILL[s.kind]}
            stroke={s.kind === "half" ? "var(--line)" : undefined}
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
