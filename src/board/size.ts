import { FIELD_OF_VIEW, TILT } from "./frame.ts";
import { SCALE } from "./space.ts";

/** Half the width of each kind of place, and full widths of lines, on a
 * desktop showing the whole country. */
export const PIXELS = {
  city: 4.6,
  junction: 3.1,
  dot: 2.5,
  road: 2.3,
  owned: 5,
  glow: 12,
} as const;

/** Pixels per map unit when the whole country fits on a desktop. */
const WHOLE = 1.25;

/** How much bigger things get up close, for a zoom in pixels per map unit. */
export const growth = (zoom: number): number =>
  Math.min(1.8, Math.max(0.5, (zoom / WHOLE) ** 0.55));

const HALF = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);

/** The zoom for a camera this high, if it looked straight down. */
export const zoomAt = (up: number, height: number): number =>
  (height / (2 * up * HALF)) * SCALE;

const SLANT = Math.cos(TILT);

/** The zoom in the middle of the screen, with the camera's slant. */
export const middleZoom = (up: number, height: number): number =>
  zoomAt(up, height) * SLANT;

/** As close as the camera comes, where names are about 32 pixels tall. */
const CLOSEST = 3.4;
export const nearest = (height: number): number =>
  (height / (2 * CLOSEST * HALF)) * SCALE;
