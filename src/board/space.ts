import type { Point } from "./geometry.ts";

/** World units per map unit. The board lies flat, with y up. */
export const SCALE = 0.01;
const CENTER = { x: 500, y: 300 };

/** Heights that keep flat shapes in order. */
export const LAYER = {
  patch: 0.002,
  regionName: 0.004,
  highlight: 0.006,
  track: 0.01,
  dot: 0.014,
  ring: 0.016,
  city: 0.02,
  label: 0.024,
  train: 0.03,
} as const;

export function toWorld({ x, y }: Point, height = 0): [number, number, number] {
  return [(x - CENTER.x) * SCALE, height, (y - CENTER.y) * SCALE];
}

export function toMap(worldX: number, worldZ: number): Point {
  return { x: worldX / SCALE + CENTER.x, y: worldZ / SCALE + CENTER.y };
}
