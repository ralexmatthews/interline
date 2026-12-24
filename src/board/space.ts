import type { Point } from "./geometry.ts";

/** World units per map unit. The board lies flat, with y up. */
export const SCALE = 0.1;
/** Size of everything standing on the board: cities, tracks and trains. */
export const PIECES = 0.56;
/** Size of the names on it: city cards and regions. */
export const CARDS = 0.75;
const CENTER = { x: 500, y: 300 };

/** Heights that keep flat shapes in order. The board's surface is 0. */
export const LAYER = {
  patch: 0.012,
  border: 0.03,
  regionName: 0.035,
  highlight: 0.05,
  ring: 0.06,
  /** Over the city dots and track posts, and under the trains. */
  card: 0.27,
  /** Over the city cards, so they never hide it. */
  trainRing: 0.29,
} as const;

export function toWorld({ x, y }: Point, height = 0): [number, number, number] {
  return [(x - CENTER.x) * SCALE, height, (y - CENTER.y) * SCALE];
}

export function toMap(worldX: number, worldZ: number): Point {
  return { x: worldX / SCALE + CENTER.x, y: worldZ / SCALE + CENTER.y };
}
