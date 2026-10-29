// The free part of the map when fitting routes and points: beside the panel on wide screens,
// above the collapsed bottom sheet on phones (shell.css: .panel at max-width 600px).

const PANEL_SPACE = 380 + 2 * 16 + 40; // panel width, its margins, and air
const SHEET_SHARE = 0.4; // the collapsed sheet's max-height: 40dvh
const AIR = 24;

export type Padding = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

/**
 * fitBounds padding for a window of `width` × `height` px; on phones the map's attribution
 * (`attribution` px high) sits on top of the sheet.
 */
export function fitPadding(
  width: number,
  height: number,
  attribution = 0,
): Padding {
  if (width > 600) return { top: 80, bottom: 80, left: PANEL_SPACE, right: 80 };
  return {
    top: 60,
    bottom: Math.round(height * SHEET_SHARE) + attribution + AIR,
    left: 40,
    right: 60, // clear of the map controls (44 px and their 10 px margin)
  };
}

/** fitBounds padding for `map` now (MapView measures the attribution as --map-attribution-height). */
export function mapPadding(map: { getContainer(): HTMLElement }): Padding {
  const css = getComputedStyle(map.getContainer());
  const attribution =
    parseFloat(css.getPropertyValue("--map-attribution-height")) || 0;
  return fitPadding(window.innerWidth, window.innerHeight, attribution);
}
