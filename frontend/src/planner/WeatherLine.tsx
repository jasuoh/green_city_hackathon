import { useEffect, useState } from "react";
import { ApiError, fetchWeather } from "../api/client";
import type { WeatherDay } from "../api/types";
import { useApp } from "../app/state";
import { sunElevation } from "../app/sun";
import { t } from "../i18n";
import { START_VIEW } from "../map/style";
import { today } from "./timeSlots";
import {
  noWeatherText,
  weatherAt,
  weatherLineState,
  weatherText,
} from "./weatherText";

/**
 * One line on the weather at the chosen time. A day without data (beyond the forecast) says so;
 * when the weather service fails the line stays hidden and the rest works.
 */
export function WeatherLine() {
  const { state } = useApp();
  const { date, time, language } = state;
  // one request per day; the time slider only picks another hour of it
  const [day, setDay] = useState<WeatherDay | null>(null);
  const [noData, setNoData] = useState<string | null>(null); // the date that has none

  useEffect(() => {
    const controller = new AbortController();
    // a day loaded for another date is ignored below until this one arrives
    fetchWeather(date, controller.signal).then(setDay, (e: unknown) => {
      if (e instanceof ApiError && e.status === 404) setNoData(date);
    });
    return () => controller.abort();
  }, [date]);

  const shown = weatherLineState(day, noData, date);
  if (shown === "none")
    return (
      <p className="weather-line">{noWeatherText(date, today(), language)}</p>
    );
  const w = shown === "weather" ? weatherAt(day!, time) : null;
  const night = sunElevation(`${date}T${time}`, ...START_VIEW.center) < 0;
  const text = w && weatherText(w, language, night);
  if (!text) return null;
  return (
    <p className="weather-line">
      <span className="visually-hidden">{`${t(language, "weatherLabel")}: `}</span>
      {text}
      <span className="weather-source">{t(language, "weatherSource")}</span>
    </p>
  );
}
