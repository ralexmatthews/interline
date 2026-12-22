import type { Point } from "./geometry.ts";
import type { Screen } from "./layout.ts";
import { SCALE } from "./space.ts";

export const FIELD_OF_VIEW = 32;
/** How far the camera leans back from straight down, in radians. */
export const TILT = 0.72;
/** Room for the corner plates and names, in screen pixels. */
const MARGIN = { x: 60, y: 110 };
/** Close enough to read, with neighboring cities in view. */
const NEAREST = 42;

const SIN = Math.sin(TILT);
const COS = Math.cos(TILT);

/** Where to look, and from how far, to see every point. */
export function frame(points: readonly Point[], { width, height }: Screen) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const center = {
    x: (Math.min(...xs) + Math.max(...xs)) / 2,
    y: (Math.min(...ys) + Math.max(...ys)) / 2,
  };
  const half = Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
  const roomX = half * Math.max(0.2, (width - 2 * MARGIN.x) / height);
  const roomY = half * Math.max(0.2, 1 - (2 * MARGIN.y) / height);
  const across = ({ x }: Point) => (x - center.x) * SCALE;
  const down = ({ y }: Point) => (y - center.y) * SCALE;
  const distance = points.reduce(
    (far, p) =>
      Math.max(
        far,
        down(p) * SIN + Math.abs(across(p)) / roomX,
        down(p) * SIN + (Math.abs(down(p)) * COS) / roomY,
      ),
    NEAREST,
  );
  const project = (p: Point): Point => {
    const depth = (distance - down(p) * SIN) * half;
    return {
      x: width / 2 + ((across(p) / depth) * height) / 2,
      y: height / 2 + (((down(p) * COS) / depth) * height) / 2,
    };
  };
  return { center, distance, project };
}
