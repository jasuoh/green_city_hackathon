import { type FormEvent, useId, useState } from "react";
import { searchPlaces } from "../api/client";
import type { NamedPlace, Place } from "../api/types";
import { useApp } from "../app/state";
import { type Messages, t } from "../i18n";
import { byCategory, placeText, shortLabel, uniqueByLabel } from "./places";

const CATEGORY: Record<string, keyof Messages> = {
  transport: "categoryTransport",
  city: "categoryCity",
  education: "categoryEducation",
  park: "categoryPark",
  culture: "categoryCulture",
  event: "categoryEvent",
};

type Props = { which: "start" | "end"; places: NamedPlace[] };

type Search =
  { state: "idle" | "searching" | "failed" } | { state: "done"; hits: Place[] };

/** Start or destination: search on submit (Nominatim policy) or pick an important place. */
export function PlaceSearch({ which, places }: Props) {
  const { state, dispatch } = useApp();
  const lang = state.language;
  const place = state[which];
  const id = useId();
  const text = placeText(place, lang);
  const [query, setQuery] = useState(text);
  const [search, setSearch] = useState<Search>({ state: "idle" });

  // A map click, a quick choice or a language switch changes the name: show it in the field
  const [shown, setShown] = useState(text);
  if (text !== shown) {
    setShown(text);
    setQuery(text);
  }

  const choose = (p: Place) => {
    dispatch({ type: which === "start" ? "setStart" : "setEnd", place: p });
    setSearch({ state: "idle" });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearch({ state: "searching" });
    try {
      setSearch({
        state: "done",
        hits: uniqueByLabel(await searchPlaces(q, lang)),
      });
    } catch {
      setSearch({ state: "failed" });
    }
  };

  const label = t(lang, which === "start" ? "startLabel" : "endLabel");
  return (
    <div className="place">
      <form className="place-search" onSubmit={submit} role="search">
        <label htmlFor={`${id}-q`}>
          <span className={`dot dot-${which}`} aria-hidden="true" />
          {label}
        </label>
        <div className="place-row">
          <input
            id={`${id}-q`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, "searchPlaceholder")}
            autoComplete="off"
          />
          <button type="submit" className="button-secondary">
            {t(lang, "searchButton")}
          </button>
        </div>
      </form>
      <div aria-live="polite">
        {search.state === "searching" && (
          <p className="hint">{t(lang, "searching")}</p>
        )}
        {search.state === "failed" && (
          <p className="hint">{t(lang, "searchFailed")}</p>
        )}
        {search.state === "done" &&
          (search.hits.length ? (
            <ul className="hits">
              {search.hits.map((h) => (
                <li key={`${h.lon},${h.lat}`}>
                  <button
                    type="button"
                    onClick={() => choose({ ...h, label: shortLabel(h.label) })}
                  >
                    {h.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint">{t(lang, "noPlaceFound")}</p>
          ))}
      </div>
      {places.length > 0 && (
        <div className="field">
          <label htmlFor={`${id}-quick`} className="visually-hidden">
            {`${label}: ${t(lang, "quickChoice")}`}
          </label>
          <select
            id={`${id}-quick`}
            value=""
            onChange={(e) => {
              const p = places.find((x) => x.id === e.target.value);
              if (p) choose({ label: p.name[lang], lon: p.lon, lat: p.lat });
            }}
          >
            <option value="" disabled>
              {`${t(lang, "quickChoice")}: ${t(lang, "quickChoicePlaceholder")}`}
            </option>
            {byCategory(places).map(([category, ps]) => (
              <optgroup
                key={category}
                label={
                  CATEGORY[category] ? t(lang, CATEGORY[category]) : category
                }
              >
                {ps.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name[lang]}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
