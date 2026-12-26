import outline from "../../data/us-outline.json";
import type { Point } from "../data/highwayMap.ts";

type Line = [number, number][];

/** The lower 48, in map units. From us-atlas (ISC license). */
export const LAND = outline.land as Line[];
export const STATE_LINES = outline.borders as Line[];

/** Where each ring crosses this height. */
const crossingsAt = (y: number): number[][] =>
  LAND.map((ring) =>
    ring.flatMap(([ax, ay], i) => {
      const [bx, by] = ring.at(i - 1)!;
      return ay > y !== by > y ? [((bx - ax) * (y - ay)) / (by - ay) + ax] : [];
    }),
  );

/** The last one asked for: points are mostly checked row by row. */
let row = { y: NaN, crossings: [] as number[][] };

export function onLand({ x, y }: Point): boolean {
  if (row.y !== y) row = { y, crossings: crossingsAt(y) };
  return row.crossings.some(
    (ring) => ring.filter((crossing) => x < crossing).length % 2 === 1,
  );
}
