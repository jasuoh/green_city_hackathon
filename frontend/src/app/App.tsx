import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { LonLat } from "../api/types";
import { t } from "../i18n";
import { Air } from "../map/layers/Air";
import { Buildings } from "../map/layers/Buildings";
import { Danger } from "../map/layers/Danger";
import { Green } from "../map/layers/Green";
import { Rain } from "../map/layers/Rain";
import { Shadows } from "../map/layers/Shadows";
import { Trees } from "../map/layers/Trees";
import { MapView } from "../map/MapView";
import { PlaceLabels } from "../map/PlaceLabels";
import { Routes } from "../map/layers/Routes";
import { seasonOf } from "../map/season";
import { START_VIEW } from "../map/style";
import { LanguageSwitch } from "./LanguageSwitch";
import { Legend } from "./Legend";
import { fromQuery, toQuery } from "./share";
import { SheetToggle } from "./Sheet";
import { afterRoute } from "./sheetTrip";
import { AppContext, dangerShown, initialState, reducer } from "./state";
import { sunElevation } from "./sun";
import { resolveTheme } from "./theme";
import { simulation } from "../nav/navMath";
import { NavMap } from "../nav/NavMap";
import { NavPanel } from "../nav/NavPanel";
import { today } from "../planner/timeSlots";
import { liveSlot } from "../nav/live";
import { useNavigation } from "../nav/useNavigation";
import { useWakeLock } from "../nav/useWakeLock";
import { MapClick } from "../planner/MapClick";
import { Planner } from "../planner/Planner";
import { SimulateButton } from "../planner/SimulateButton";
import { routeRequest } from "../planner/useRoute";
import { isRainDemo } from "../rain/demo";
import { useRadar } from "../rain/useRadar";
import { ThemeSwitch } from "./ThemeSwitch";
import { useSheetHeight } from "./useSheetHeight";
import "./shell.css";

/** The mark: a circle half in sun, half in shade. */
function Mark() {
  return (
    <svg className="mark" viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="12" />
      <path d="M14 2a12 12 0 0 1 0 24z" />
    </svg>
  );
}

/** Loads the rain radar; inside the app context, which the shell provides. */
function RadarLoader() {
  useRadar();
  return null;
}

/**
 * The shell: the map full size, the planner panel on the left with the header and switches.
 * On phones the panel is a bottom sheet, collapsed to start, destination and the finding.
 */
function App() {
  // a shared link (#83) sets start, destination and settings; anything invalid keeps the default
  const [state, dispatch] = useReducer(reducer, today(), (day) =>
    fromQuery(window.location.search, initialState(day)),
  );
  const query = toQuery(state, isRainDemo());
  useEffect(() => {
    // replace, not push: the back button leaves the app instead of stepping through every change
    const { pathname, hash } = window.location;
    window.history.replaceState(
      window.history.state,
      "",
      `${pathname}${query && `?${query}`}${hash}`,
    );
  }, [query]);
  const app = useMemo(() => ({ state, dispatch }), [state]);
  const when = `${state.date}T${state.time}`;
  // Automatisch follows the sun at the chosen time: from the route, else computed for the Marktplatz
  const elevation =
    state.sunElevation ?? sunElevation(when, ...START_VIEW.center);
  const theme = resolveTheme(state.theme, elevation);
  // the map looks like the date's season; the winter toggle changes only the route (#122)
  const season = seasonOf(state.date);
  const { language, layers } = state;
  // the real walk (#65): a new route from where you are, for now
  const replan = useCallback(
    (pos: LonLat) => {
      const now = liveSlot(new Date());
      dispatch({ type: "setPlaying", playing: false });
      dispatch({ type: "setDate", date: now.date });
      dispatch({ type: "setTime", time: now.time });
      dispatch({
        type: "setStart",
        place: {
          label: t(language, "navHere"),
          lon: pos[0],
          lat: pos[1],
          gps: true,
        },
      });
    },
    [language],
  );
  // a new place, mode, season or time ends a simulated walk; the real walk follows new routes
  const nav = useNavigation(
    state.route,
    JSON.stringify(routeRequest(state)),
    language,
    replan,
    when,
  );
  const navigating = nav.view !== null || nav.waiting !== null;
  useWakeLock(navigating);
  const { setFollow } = nav;
  const stopFollowing = useCallback(() => setFollow(false), [setFollow]);
  // the nav panel had the focus; when it goes, the button that started the walk gets it back
  const simulateButton = useRef<HTMLButtonElement>(null);
  const wasNavigating = useRef(false);
  useEffect(() => {
    if (wasNavigating.current && !navigating) simulateButton.current?.focus();
    wasNavigating.current = navigating;
  }, [navigating]);

  const fitKey = `${state.start?.lon},${state.start?.lat}|${state.end?.lon},${state.end?.lat}`;
  const panel = useRef<HTMLElement>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  useSheetHeight(panel);
  // the first route for a new start and destination: close the sheet, so the map shows the
  // route. Only a new route counts: right after a new start or end the old one is still there.
  const latestKey = useRef(fitKey);
  useEffect(() => {
    latestKey.current = fitKey;
  }, [fitKey]);
  const shownKey = useRef("");
  const [newTrip, setNewTrip] = useState(0);
  useEffect(() => {
    const next = afterRoute(shownKey.current, latestKey.current, !!state.route);
    shownKey.current = next.shown;
    if (!next.collapse) return;
    setSheetOpen(false);
    setNewTrip((n) => n + 1);
  }, [state.route]);
  // collapsed, the sheet is too short for the fields and the card: scroll to the finding
  // (after the commit that closed the sheet, so it scrolls in the collapsed layout)
  useEffect(() => {
    if (newTrip && window.matchMedia("(max-width: 600px)").matches)
      panel.current
        ?.querySelector(".route-card")
        ?.scrollIntoView({ block: "nearest" });
  }, [newTrip]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = language;
    document.title = t(language, "documentTitle");
  }, [theme, language]);

  return (
    <AppContext value={app}>
      <RadarLoader />
      <MapView theme={theme} language={language}>
        <Green visible={layers.green} theme={theme} season={season} />
        <Shadows
          visible={layers.shadows}
          theme={theme}
          time={when}
          playing={state.playing && state.rainFrame === null}
        />
        <Trees visible={layers.trees} theme={theme} season={season} />
        <Danger visible={dangerShown(state)} theme={theme} />
        <Air visible={layers.air} language={language} />
        <Rain
          visible={layers.rain}
          theme={theme}
          time={when}
          radar={state.radar}
          frame={state.rainFrame}
          language={language}
        />
        <Buildings visible={layers.buildings} theme={theme} />
        {/* while walking: the route walked (the old one until a new one arrives), and no fit that
            would fight the camera following you */}
        <Routes
          route={navigating ? nav.route : state.route}
          theme={theme}
          fitKey={navigating ? null : fitKey}
        />
        <MapClick theme={theme} disabled={navigating} />
        <NavMap view={nav.view} onDrag={stopFollowing} />
        <PlaceLabels language={language} disabled={navigating} />
      </MapView>
      {/* hidden, not removed, while navigating: the planner keeps its route request */}
      <aside
        ref={panel}
        id="planner-sheet"
        className={`panel planner-panel${sheetOpen ? " sheet-open" : ""}`}
        aria-label={t(language, "panelLabel")}
        hidden={navigating}
      >
        <SheetToggle
          open={sheetOpen}
          onChange={setSheetOpen}
          controls="planner-sheet"
          language={language}
        />
        <header className="panel-header">
          <div className="brand">
            <Mark />
            <div>
              <h1>{t(language, "appTitle")}</h1>
              <p className="subtitle">{t(language, "appSubtitle")}</p>
            </div>
          </div>
          <div className="switches">
            <LanguageSwitch />
            <ThemeSwitch />
          </div>
        </header>
        <Planner
          routeActions={
            <SimulateButton
              ref={simulateButton}
              onSimulate={() => {
                // a running day would move the time under the walk and end it at 21:00
                dispatch({ type: "setPlaying", playing: false });
                // the slider goes back to the route's time, so both match after the walk
                dispatch({ type: "previewTime", time: state.routeTime });
                nav.start(simulation, true);
              }}
              onStart={() => {
                dispatch({ type: "setPlaying", playing: false });
                nav.startLive();
              }}
              problem={nav.problem}
            />
          }
        />
        {/* the legend with every layer switch, folded so planning and the result fit on one screen */}
        <details className="map-section">
          <summary>{t(language, "mapSection")}</summary>
          <Legend />
        </details>
      </aside>
      {navigating && nav.route && (
        <NavPanel nav={nav} route={nav.route} language={language} />
      )}
    </AppContext>
  );
}

export default App;
