import { useEffect, useState } from "react";
import { fetchWeather } from "../api/client";
import type { WeatherDay } from "../api/types";
import { useApp } from "../app/state";
import { sunElevation } from "../app/sun";
import { t } from "../i18n";
import { START_VIEW } from "../map/style";
import { weatherAt, weatherText } from "./weatherText";

/** One line on the weather at the chosen time; hidden when the weather is not available. */
export function WeatherLine() {
  const { state } = useApp();
  const { date, time, language } = state;
  // one request per day; the time slider only picks another hour of it
  const [day, setDay] = useState<WeatherDay | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    // a day loaded for another date is ignored below until this one arrives;
    // 404 (no data for the day), 502 or no network: the line stays hidden, the rest works
    fetchWeather(date, controller.signal).then(setDay, () => {});
    return () => controller.abort();
  }, [date]);

  const w = day && day.date === date ? weatherAt(day, time) : null;
  const night = sunElevation(`${date}T${time}`, ...START_VIEW.center) < 0;
  const text = w && weatherText(w, language, night);
  if (!day || !text) return null;
  return (
    <p className="weather-line">
      <span className="visually-hidden">{`${t(language, "weatherLabel")}: `}</span>
      {text}
      <span className="weather-source">{day.attribution}</span>
    </p>
  );
}
