import type { Point } from "../data/highwayMap.ts";

export type Screen = { width: number; height: number };
export type Rect = { x0: number; y0: number; x1: number; y1: number };

export const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
  Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** From a point to the nearest edge of a box, 0 inside it. */
export const reach = ({ x, y }: Point, box: Rect): number =>
  Math.hypot(
    Math.max(box.x0 - x, 0, x - box.x1),
    Math.max(box.y0 - y, 0, y - box.y1),
  );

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

const holds = (box: Rect, { x, y }: Point): boolean =>
  x >= box.x0 && x <= box.x1 && y >= box.y0 && y <= box.y1;

/** Whether a place and the tag on it are on the screen, clear of plates. */
export const inSight = (
  place: Point,
  tag: Rect,
  { width, height }: Screen,
  plates: readonly Rect[],
): boolean =>
  holds({ x0: 10, y0: 10, x1: width - 10, y1: height - 10 }, place) &&
  plates.every((plate) => !holds(plate, place) && overlap(plate, tag) === 0);

/** How far to the side of its way a sign can go, in pixels. */
const ASIDE = [0, 45, -45, 90, -90, 135, -135];

/**
 * Where to put a sign for a place that is out of sight: near the edge of
 * `room`, on the way there from the middle, and clear of what is `taken`. When
 * that way is full, such as along a route, it goes a little to the side.
 */
export function signFor(
  place: Point,
  { width, height }: Screen,
  room: Rect,
  taken: readonly Rect[],
): Rect {
  const middle = {
    x: (room.x0 + room.x1) / 2,
    y: (room.y0 + room.y1) / 2,
  };
  const [dx, dy] = [place.x - middle.x, place.y - middle.y];
  const across = Math.max(0, (room.x1 - room.x0 - width) / 2);
  const down = Math.max(0, (room.y1 - room.y0 - height) / 2);
  const far = Math.min(
    1,
    dx === 0 ? 1 : across / Math.abs(dx),
    dy === 0 ? 1 : down / Math.abs(dy),
  );
  const long = Math.hypot(dx, dy) || 1;
  const at = (part: number, aside: number) => {
    const x = middle.x + dx * part - (dy / long) * aside;
    const y = middle.y + dy * part + (dx / long) * aside;
    return boxAround(
      {
        x: Math.max(middle.x - across, Math.min(middle.x + across, x)),
        y: Math.max(middle.y - down, Math.min(middle.y + down, y)),
      },
      width,
      height,
    );
  };
  for (const aside of ASIDE)
    // Further to the side it stays near the edge, so the arrow stays true.
    for (let part = far; part > far / 2; part -= far / 60) {
      const box = at(part, aside);
      if (taken.every((other) => overlap(other, box) === 0)) return box;
    }
  return at(far, 0);
}

/** The parts of the board under a plate, message or button. */
export function platesOver(layer: HTMLElement): Rect[] {
  const plates = layer.closest(".game")!.querySelectorAll(".plate, .do");
  return [...plates].map((plate) => rectOn(layer, plate));
}

/** What the notch and the corners of a phone leave free. */
export function roomOn(layer: HTMLElement): Rect {
  const game = layer.closest(".game")!;
  const top = rectOn(layer, game.querySelector(".top")!);
  const bottom = rectOn(layer, game.querySelector(".bottom")!);
  return { ...top, y1: bottom.y1 };
}

function rectOn(layer: HTMLElement, element: Element): Rect {
  const { left, top } = layer.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return {
    x0: box.left - left,
    y0: box.top - top,
    x1: box.right - left,
    y1: box.bottom - top,
  };
}
