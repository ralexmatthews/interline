import outline from "../../data/us-outline.json";

import type { Point } from "./geometry.ts";

type Line = [number, number][];

/** The lower 48, in map units. From us-atlas (ISC license). */
export const LAND = outline.land as Line[];
export const STATE_LINES = outline.borders as Line[];

export function onLand({ x, y }: Point): boolean {
  return LAND.some((ring) => {
    let inside = false;
    ring.forEach(([ax, ay], i) => {
      const [bx, by] = ring.at(i - 1)!;
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
        inside = !inside;
    });
    return inside;
  });
}
