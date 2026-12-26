import type { Point } from "../data/highwayMap.ts";

/** World units per map unit. The board lies flat, with y up. */
export const SCALE = 0.1;
const CENTER = { x: 500, y: 300 };

/** Heights that keep flat shapes in order. The board's surface is 0. */
export const LAYER = {
  border: 0.02,
  /** Under a road that is selected or planned. */
  glow: 0.04,
  roadEdge: 0.06,
  road: 0.08,
  dot: 0.1,
  truckRing: 0.16,
} as const;

export function toWorld({ x, y }: Point, height = 0): [number, number, number] {
  return [(x - CENTER.x) * SCALE, height, (y - CENTER.y) * SCALE];
}

export function toMap(worldX: number, worldZ: number): Point {
  return { x: worldX / SCALE + CENTER.x, y: worldZ / SCALE + CENTER.y };
}
