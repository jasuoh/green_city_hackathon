// The one store of the app (docs/frontend-plan.md, "State"): planner, theme, language, layers.
// A reducer plus a context; App provides it, everything else reads it with useApp().
import { createContext, type Dispatch, useContext } from "react";
import type {
  Language,
  Mode,
  Place,
  Radar,
  RouteResponse,
  Season,
} from "../api/types";
import { isRainDemo, nextSlot } from "../rain/demo";
import type { ThemeSetting } from "./theme";

export type LayerId =
  "buildings" | "shadows" | "danger" | "trees" | "green" | "air" | "rain";

export type AppState = {
  start: Place | null;
  end: Place | null;
  mode: Mode;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM, what the slider shows (shadows follow it while dragging)
  routeTime: string; // HH:MM the route is asked for; follows `time` after the slider is released
  season: Season;
  theme: ThemeSetting;
  language: Language;
  layers: Record<LayerId, boolean>;
  route: RouteResponse | null;
  /** Sun elevation of the route answer, for the chosen date and time; null when unknown. */
  sunElevation: number | null;
  /** The play button runs the day on the slider (#84). */
  playing: boolean;
  /** The rain nowcast (#82); null until it is loaded or when it is not available. */
  radar: Radar | null;
  /** The radar frame the play button shows (#84); null: the frame of the slider's time. */
  rainFrame: number | null;
};

export type Action =
  | { type: "setStart" | "setEnd"; place: Place | null }
  | { type: "clearTrip" }
  | { type: "setMode"; mode: Mode }
  | { type: "setTime" | "previewTime" | "commitTime"; time: string }
  | { type: "setDate"; date: string }
  | { type: "toggleWinter" }
  | { type: "setTheme"; theme: ThemeSetting }
  | { type: "setLanguage"; language: Language }
  | { type: "toggleLayer"; layer: LayerId }
  | { type: "setRoute"; route: RouteResponse | null }
  | { type: "setPlaying"; playing: boolean }
  | { type: "setRadar"; radar: Radar | null }
  | { type: "setRainFrame"; frame: number | null };

/** English if the browser asks for it, else German (the default). */
const browserLanguage = (): Language =>
  globalThis.navigator?.language?.toLowerCase().startsWith("en") ? "en" : "de";

/**
 * Danger spots on the map: only with a bike route, because the sensor bikes measured bike
 * streets only; the start screen stays calm. The legend switch still turns them off.
 */
export function dangerShown(state: AppState): boolean {
  return state.layers.danger && state.route?.mode === "bike";
}

export function initialState(today: string): AppState {
  // the rain demo starts now, inside the radar's two hours
  const time = isRainDemo() ? nextSlot() : "15:00";
  return {
    start: null,
    end: null,
    mode: "bike",
    date: today,
    time,
    routeTime: time,
    season: "summer",
    theme: "auto",
    language: browserLanguage(),
    layers: {
      buildings: true,
      shadows: true,
      danger: true,
      trees: true,
      green: true,
      air: false, // off at the start, so it does not compete with the route
      rain: isRainDemo(), // on for the demo rain, else off until asked for
    },
    route: null,
    sunElevation: null,
    playing: false,
    radar: null,
    rainFrame: null,
  };
}

/** A new time or date shows the radar at that time again, and ends the radar's play. */
function endRainPlay(state: AppState): Partial<AppState> {
  if (state.rainFrame === null) return {};
  return { rainFrame: null, playing: false };
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "setStart":
      return { ...state, start: action.place };
    case "setEnd":
      return { ...state, end: action.place };
    // "Clear route": start, destination and their route go; time, mode and layers stay
    case "clearTrip":
      return {
        ...state,
        start: null,
        end: null,
        route: null,
        sunElevation: null,
      };
    case "setMode":
      return { ...state, mode: action.mode };
    // The route's elevation belongs to its time: a new time or date makes it unknown again
    case "setTime":
      return {
        ...state,
        time: action.time,
        routeTime: action.time,
        sunElevation: null,
        ...endRainPlay(state),
      };
    // the slider moves: the map shows the radar at its time again
    case "previewTime":
      return {
        ...state,
        time: action.time,
        sunElevation: null,
        ...endRainPlay(state),
      };
    // The slider was released: only the route follows, so a late commit cannot move the slider
    case "commitTime":
      return { ...state, routeTime: action.time };
    case "setPlaying":
      return { ...state, playing: action.playing };
    case "setRadar":
      return { ...state, radar: action.radar };
    case "setRainFrame":
      return { ...state, rainFrame: action.frame };
    case "setDate":
      return {
        ...state,
        date: action.date,
        sunElevation: null,
        ...endRainPlay(state),
      };
    case "toggleWinter":
      return {
        ...state,
        season: state.season === "summer" ? "winter" : "summer",
      };
    case "setTheme":
      return { ...state, theme: action.theme };
    case "setLanguage":
      return { ...state, language: action.language };
    case "toggleLayer":
      // the rain radar's play ends with its layer
      if (action.layer === "rain" && state.rainFrame !== null)
        return {
          ...state,
          layers: { ...state.layers, rain: !state.layers.rain },
          playing: false,
          rainFrame: null,
        };
      return {
        ...state,
        layers: {
          ...state.layers,
          [action.layer]: !state.layers[action.layer],
        },
      };
    // An answer for an older time can arrive late; its elevation is then not the chosen time's
    case "setRoute":
      return {
        ...state,
        route: action.route,
        sunElevation:
          action.route?.time === `${state.date}T${state.time}`
            ? action.route.sun.elevation
            : null,
      };
  }
}

export const AppContext = createContext<{
  state: AppState;
  dispatch: Dispatch<Action>;
} | null>(null);

export function useApp(): { state: AppState; dispatch: Dispatch<Action> } {
  const app = useContext(AppContext);
  if (!app) throw new Error("useApp outside AppContext");
  return app;
}
