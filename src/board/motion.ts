import type { Point } from "../data/highwayMap.ts";

/** Something on its way to 0. */
export type Moving = { at: number; speed: number };

/**
 * Brings it closer to 0, starting and stopping softly, in about twice `time`.
 * If more is added all the time, it settles into an even speed that many
 * seconds behind. The same at any frame rate.
 */
export function settle(
  { at, speed }: Moving,
  time: number,
  delta: number,
): Moving {
  const pull = 2 / time;
  const push = speed + pull * at;
  const fade = Math.exp(-pull * delta);
  return {
    at: (at + push * delta) * fade,
    speed: (speed - pull * push * delta) * fade,
  };
}

/**
 * The angle between a truck and its trailer, once it has pulled the trailer
 * `along`, in lengths of the trailer. The trailer's wheels only roll forward,
 * so it swings in behind the truck, whatever the frame rate.
 */
export const straighten = (bend: number, along: number): number =>
  2 * Math.atan(Math.tan(bend / 2) * Math.exp(-along));

export const lengthOf = (line: readonly Point[]): number =>
  line
    .slice(1)
    .reduce(
      (sum, { x, y }, i) => sum + Math.hypot(x - line[i]!.x, y - line[i]!.y),
      0,
    );

/** The last part of a line, this long. */
export function lastPart(line: readonly Point[], length: number): Point[] {
  const part = [line.at(-1)!];
  let left = length;
  for (let i = line.length - 2; i >= 0 && left > 0; i--) {
    const [from, to] = [line[i]!, line[i + 1]!];
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    if (long === 0) continue;
    const share = Math.min(1, left / long);
    part.unshift({
      x: to.x + (from.x - to.x) * share,
      y: to.y + (from.y - to.y) * share,
    });
    left -= long;
  }
  return part;
}

/** Where a truck is drawn right now, in map units. It is behind the game while
 * it drives. */
export type Drawn = Point & { moving: boolean };
/** By seat. Changes with every frame, without telling React. */
export type DrawnTrucks = Map<number, Drawn>;
