// What the route card shows: both routes side by side and the one finding that matters.
import type { Language, RouteResponse, RouteVariant } from "../api/types";
import { formatDistance, formatDuration, formatShare } from "../format";
import { t } from "../i18n";
import { type HeatWeather, heatText } from "./heat";

export type CardRow = {
  key: "fastest" | "cool_safe";
  label: string;
  distance: string;
  duration: string;
  shade: string;
  danger: string;
};

export type CardModel = {
  rows: CardRow[];
  finding: string;
  heat: string | null;
};

const twoDecimals = (lang: Language) =>
  new Intl.NumberFormat(lang, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

function row(key: CardRow["key"], v: RouteVariant, lang: Language): CardRow {
  return {
    key,
    label: t(lang, key === "fastest" ? "routeFastest" : "routeCool"),
    distance: formatDistance(v.length_m, lang),
    duration: formatDuration(v.time_s, lang),
    shade: formatShare(v.shade, lang),
    // no sensor-bike data on foot
    danger: v.danger === null ? "–" : twoDecimals(lang).format(v.danger),
  };
}

/** The finding: what the cool & safe route costs and gains against the fastest one. */
function finding(route: RouteResponse, lang: Language): string {
  // in rain the cool route looks for cover, day and night, and summer or winter alike
  const rain = !!route.rain;
  if (route.sun.elevation < 0 && !rain) return t(lang, "findingNight");
  const winter = route.season === "winter" && !rain;
  const pct = (x: number) => Math.round(x * 100);
  // in winter the cool & safe route looks for sun, so the gain is less shade
  const gain = winter
    ? pct(route.fastest.shade) - pct(route.cool_safe.shade)
    : pct(route.cool_safe.shade) - pct(route.fastest.shade);
  if (gain <= 0)
    return t(
      lang,
      rain
        ? "findingNoneCover"
        : winter
          ? "findingNoneSun"
          : "findingNoneShade",
    );
  // the difference of the rounded durations, so the finding matches the table
  const min = (v: RouteVariant) => Math.round(v.time_s / 60);
  const minutes = min(route.cool_safe) - min(route.fastest);
  const key =
    minutes < 0
      ? "findingFaster"
      : minutes === 0
        ? "findingSame"
        : "findingLonger";
  return t(lang, key)
    .replace("{min}", String(Math.abs(minutes)))
    .replace(
      "{pp}",
      `${gain} ${t(lang, gain === 1 ? "findingPoint" : "findingPoints")}`,
    )
    .replace(
      "{what}",
      t(
        lang,
        rain
          ? "findingWhatCover"
          : winter
            ? "findingWhatSun"
            : "findingWhatShade",
      ),
    );
}

export function cardModel(
  route: RouteResponse,
  lang: Language,
  hour: HeatWeather | null = null,
): CardModel {
  return {
    rows: [
      row("fastest", route.fastest, lang),
      row("cool_safe", route.cool_safe, lang),
    ],
    finding: finding(route, lang),
    heat: heatText(route, hour, lang),
  };
}

/** The finding split around its key number ("+2 min", or the "5" of "5 points"); null if it has none. */
export function splitKeyNumber(text: string): [string, string, string] | null {
  const m = text.match(/^(.*?)(\+?\d+(?: min)?)(.*)$/);
  return m ? [m[1], m[2], m[3]] : null;
}
