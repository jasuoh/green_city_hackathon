import { type FocusEvent, type FormEvent, useId, useState } from "react";
import { searchPlaces } from "../api/client";
import type { NamedPlace, Place } from "../api/types";
import { useApp } from "../app/state";
import { type Messages, t } from "../i18n";
import {
  catalogPlace,
  type DisplayPlace,
  placeText,
  shortLabel,
  suggestPlaces,
  uniqueByLabel,
} from "./places";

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

/**
 * Start or destination in one field: while it has focus, the important places matching the text
 * are suggested; Enter searches an address (on submit only, Nominatim policy).
 */
export function PlaceSearch({ which, places }: Props) {
  const { state, dispatch } = useApp();
  const lang = state.language;
  const place = state[which];
  const id = useId();
  const text = placeText(place, lang);
  const [query, setQuery] = useState(text);
  const [search, setSearch] = useState<Search>({ state: "idle" });
  const [open, setOpen] = useState(false);
  const [edited, setEdited] = useState(false);

  // Sync a new selection, and localize a pristine selected label without replacing a draft.
  const selectionKey = place
    ? `${place.lon},${place.lat},${place.label},${"catalogueId" in place ? place.catalogueId : ""}`
    : "";
  const [shown, setShown] = useState({ selectionKey, text });
  if (selectionKey !== shown.selectionKey) {
    setShown({ selectionKey, text });
    setQuery(text);
    setEdited(false);
  } else if (text !== shown.text) {
    setShown({ selectionKey, text });
    if (!edited) setQuery(text);
  }

  const choose = (p: DisplayPlace) => {
    dispatch({ type: which === "start" ? "setStart" : "setEnd", place: p });
    setSearch({ state: "idle" });
    setOpen(false);
    setEdited(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setOpen(false);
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
  // the text of the chosen place suggests nothing new: show all places then
  const suggestions = open
    ? suggestPlaces(places, query === text ? "" : query, lang)
    : [];
  // close when the focus leaves the field and its suggestions
  const leave = (e: FocusEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  };
  return (
    <div className="place" onBlur={leave}>
      <form className="place-search" onSubmit={submit} role="search">
        <label htmlFor={`${id}-q`}>
          <span className={`dot dot-${which}`} aria-hidden="true" />
          {label}
        </label>
        <input
          id={`${id}-q`}
          type="search"
          enterKeyHint="search"
          maxLength={200} // the backend refuses longer queries
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setEdited(true);
            setOpen(true);
            // an emptied field (also its × button) removes the point, and with it the route
            if (!e.target.value && place)
              dispatch({
                type: which === "start" ? "setStart" : "setEnd",
                place: null,
              });
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder={t(lang, "searchPlaceholder")}
          autoComplete="off"
          aria-describedby={`${id}-help`}
        />
        <span id={`${id}-help`} className="visually-hidden">
          {t(lang, "searchHelp")}
        </span>
      </form>
      {suggestions.length > 0 && (
        <ul className="hits" aria-label={t(lang, "quickChoice")}>
          {suggestions.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => choose(catalogPlace(p, lang))}
              >
                {p.name[lang]}
                {CATEGORY[p.category] && (
                  <span className="hit-kind">
                    {t(lang, CATEGORY[p.category])}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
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
    </div>
  );
}
