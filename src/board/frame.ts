import type { Point } from "../data/highwayMap.ts";
import type { Screen } from "./layout.ts";
import { SCALE } from "./space.ts";

export const FIELD_OF_VIEW = 32;
/** How far the camera leans back from straight down, in radians. */
export const TILT = 0.5;
/** Room for the corner plates and names, in screen pixels. */
export const MARGIN = { x: 60, y: 80 };
/** The closest view to start with. Further back on a phone. */
export const closeUp = ({ width, height }: Screen): number =>
  56 * Math.min(1.45, Math.max(1, height / width));

/** Far enough to see a few days of driving. */
export const dayView = (screen: Screen): number => closeUp(screen) * 1.6;

/** Room to leave around a truck, for its buttons. */
export function hasRoom({ x, y }: Point, { width, height }: Screen): boolean {
  const side = Math.min(90, width * 0.2);
  const top = Math.min(150, height * 0.28);
  const bottom = Math.min(200, height * 0.32);
  return x > side && x < width - side && y > top && y < height - bottom;
}

/** To see a truck at all, clear of what covers the screen. */
export function inSight(
  { x, y }: Point,
  { width, height }: Screen,
  { right, bottom }: Covered,
): boolean {
  const edge = 16;
  return (
    x > edge &&
    x < width - right - edge &&
    y > edge &&
    y < height - bottom - edge
  );
}

const SIN = Math.sin(TILT);
const COS = Math.cos(TILT);

/** How much of the screen is under a sheet, in pixels. */
export type Covered = { right: number; bottom: number };
const NOTHING: Covered = { right: 0, bottom: 0 };

const HALF = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);

/** How far to look aside, in map units, so the middle is clear of a sheet. */
export function shiftFor(
  { right, bottom }: Covered,
  distance: number,
  { height }: Screen,
): Point {
  /** Map units to a pixel. */
  const unit = (2 * distance * HALF) / height / SCALE;
  return { x: (right / 2) * unit, y: ((bottom / 2) * unit) / COS };
}

/** Where to look, and from how far, to see every point. */
export function frame(
  points: readonly Point[],
  screen: Screen,
  covered = NOTHING,
) {
  const { width, height } = screen;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const center = {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
  const roomX =
    HALF *
    Math.max(
      0.2,
      (width - covered.right - 2 * Math.min(MARGIN.x, width * 0.06)) / height,
    );
  const roomY =
    HALF * Math.max(0.2, 1 - (2 * MARGIN.y + covered.bottom) / height);
  const across = ({ x }: Point) => (x - center.x) * SCALE;
  const down = ({ y }: Point) => (y - center.y) * SCALE;
  const distance = points.reduce(
    (far, p) =>
      Math.max(
        far,
        down(p) * SIN + Math.abs(across(p)) / roomX,
        down(p) * SIN + (Math.abs(down(p)) * COS) / roomY,
      ),
    closeUp(screen),
  );
  const shift = shiftFor(covered, distance, screen);
  return {
    center: { x: center.x + shift.x, y: center.y + shift.y },
    distance,
  };
}
