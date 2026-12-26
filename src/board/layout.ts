import type { Point } from "../data/highwayMap.ts";

export type Screen = { width: number; height: number };
export type Rect = { x0: number; y0: number; x1: number; y1: number };

export const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
  Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

export const boxAround = (
  { x, y }: Point,
  width: number,
  height: number,
): Rect => ({
  x0: x - width / 2,
  y0: y - height / 2,
  x1: x + width / 2,
  y1: y + height / 2,
});

const EDGE = 8;

export type Stack = { key: string; at: Point; width: number; height: number };

/** How much of a stack may be covered before it changes sides, in square
 * pixels. Keeps buttons from hopping about as the map moves. */
const STAY = 1200;

/**
 * Where to put each stack of buttons: beside its place, clear of the plates,
 * the edges and each other as far as that can be. Gives top left corners.
 */
export function placeStacks(
  stacks: readonly Stack[],
  screen: Screen,
  plates: readonly Rect[],
  /** Between a place and its buttons. */
  gap: number,
  /** The side each stack had last time, which this updates. */
  sides: Map<string, number> = new Map(),
): Map<string, Point> {
  const placed = new Map<string, Point>();
  // The places themselves should stay in sight too.
  const taken: Rect[] = [
    ...plates,
    ...stacks.map(({ at }) => boxAround(at, gap, gap)),
  ];
  for (const { key, at, width, height } of stacks) {
    const spots: Point[] = [
      { x: at.x + gap, y: at.y - height / 2 },
      { x: at.x - gap - width, y: at.y - height / 2 },
      { x: at.x - width / 2, y: at.y - gap - height },
      { x: at.x - width / 2, y: at.y + gap },
      { x: at.x + gap, y: at.y + gap },
      { x: at.x + gap, y: at.y - gap - height },
      { x: at.x - gap - width, y: at.y + gap },
      { x: at.x - gap - width, y: at.y - gap - height },
    ];
    const box = ({ x, y }: Point): Rect => ({
      x0: x,
      y0: y,
      x1: x + width,
      y1: y + height,
    });
    const inside = ({ x, y }: Point): Point => ({
      x: Math.max(EDGE, Math.min(screen.width - EDGE - width, x)),
      y: Math.max(EDGE, Math.min(screen.height - EDGE - height, y)),
    });
    let best = spots[0]!;
    let least = Infinity;
    const last = sides.get(key);
    spots.forEach((spot, side) => {
      const kept = inside(spot);
      const moved = Math.hypot(kept.x - spot.x, kept.y - spot.y);
      const cost =
        moved +
        taken.reduce((sum, t) => sum + overlap(box(kept), t), 0) -
        (side === last ? STAY : 0);
      if (cost >= least) return;
      [best, least] = [kept, cost];
      sides.set(key, side);
    });
    placed.set(key, best);
    taken.push(box(best));
  }
  return placed;
}

/** Boxes that keep clear of each other. */
export function crowd(taken: Rect[] = []) {
  const fits = (box: Rect): boolean =>
    taken.every((other) => overlap(other, box) === 0);
  return {
    fits,
    /** True if there was room. */
    add(box: Rect): boolean {
      if (!fits(box)) return false;
      taken.push(box);
      return true;
    },
    force: (box: Rect): void => void taken.push(box),
  };
}
