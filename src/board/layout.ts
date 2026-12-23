import type { Point, Rect } from "./geometry.ts";

export type Screen = { width: number; height: number };
/** Something pinned to the board. Points are in map units. */
export type Pin = { key: string } & (
  | { kind: "arrow"; to: Point }
  | { kind: "workshop" }
  /** A city's cargo or order, or cargo aboard. */
  | { kind: "cargo" }
  | { kind: "home" | "build" | "ride" | "train" | "pointer"; at: Point }
);
/** In screen pixels. `turn` is where an arrow points. */
export type Placed = Point & { turn: number; shown: boolean };

/** Reach from the middle of each kind of token, with its price below it. */
const DISC: Rect = { x0: -27, x1: 27, y0: -27, y1: 40 };
const WIDE: Rect = { x0: -62, x1: 62, y0: -27, y1: 40 };
const SIZES: Record<Pin["kind"], Rect> = {
  arrow: DISC,
  workshop: DISC,
  home: DISC,
  train: DISC,
  build: DISC,
  ride: WIDE,
  cargo: { x0: -56, x1: 56, y0: -23, y1: 23 },
  pointer: { x0: -66, x1: 66, y0: -17, y1: 17 },
};
const TRAIN: Rect = { x0: -45, x1: 45, y0: -34, y1: 26 };
const RING = 102;
const RING_GAP = 0.9;
/** Neighbors on the ring need this much between their middles. */
const CHORD = 88;
const GAP = 8;
/** Below the city, as flags and clocks stand behind it. */
const DROP = 48;
/** Pointers keep clear of the corner plates. */
const EDGE = { x: 72, y: 92 };

export const boxAt = ({ kind }: Pin, { x, y }: Point): Rect => {
  const { x0, x1, y0, y1 } = SIZES[kind];
  return { x0: x + x0, x1: x + x1, y0: y + y0, y1: y + y1 };
};

/** Turns angles just enough to leave `gap` between neighbors. */
export function spread(angles: number[], gap: number): number[] {
  const list = angles
    .map((turn, index) => ({ turn, index }))
    .toSorted((a, b) => a.turn - b.turn);
  const wanted = Math.min(gap, (2 * Math.PI) / list.length);
  for (let round = 0; round < 200 && list.length > 1; round++) {
    let moved = false;
    list.forEach((a, i) => {
      const b = list[(i + 1) % list.length]!;
      const lap = i === list.length - 1 ? 2 * Math.PI : 0;
      const short = wanted - (b.turn + lap - a.turn);
      if (short < 1e-4) return;
      a.turn -= short / 2;
      b.turn += short / 2;
      moved = true;
    });
    if (!moved) break;
  }
  const turns: number[] = [];
  for (const { turn, index } of list) turns[index] = turn;
  return turns;
}

const hits = (a: Rect, b: Rect): boolean =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** The free spot nearest to where the pin wants to be, on `screen` if given. */
function settle(
  pin: Pin,
  spot: Point,
  taken: Rect[],
  screen: Screen | null,
): Point {
  const free = (at: Point) => {
    const box = boxAt(pin, at);
    const inside =
      !screen ||
      (box.x0 >= 0 &&
        box.y0 >= 0 &&
        box.x1 <= screen.width &&
        box.y1 <= screen.height);
    return inside && !taken.some((other) => hits(box, other));
  };
  for (let reach = 0; reach <= 420; reach += 12)
    for (let i = 0; i < 16; i++) {
      // Starts straight up, then alternates sides.
      const side = i % 2 === 0 ? 1 : -1;
      const turn = -Math.PI / 2 + (side * Math.ceil(i / 2) * Math.PI) / 8;
      const at = {
        x: spot.x + reach * Math.cos(turn),
        y: spot.y + reach * Math.sin(turn),
      };
      if (free(at)) return at;
    }
  return spot;
}

/** Places every token for one frame, none on top of another. */
export function layoutPins(
  pins: readonly Pin[],
  train: Point | null,
  toScreen: (point: Point) => Point,
  screen: Screen,
  /** What is drawn on top of the board. */
  plates: readonly Rect[] = [],
): Map<string, Placed> {
  const { width, height } = screen;
  const placed = new Map<string, Placed>();
  const taken: Rect[] = [...plates];
  const put = (pin: Pin, { x, y }: Point, turn = 0, shown = true) => {
    placed.set(pin.key, { x, y, turn, shown });
    if (shown) taken.push(boxAt(pin, { x, y }));
  };
  const onScreen = ({ x, y }: Point) =>
    x >= 0 && x <= width && y >= 0 && y <= height;
  const middle = train && toScreen(train);
  const away = (spot: Point) =>
    middle ? Math.hypot(spot.x - middle.x, spot.y - middle.y) : Infinity;

  const ring: { pin: Pin; turn: number }[] = [];
  const free: { pin: Pin; spot: Point }[] = [];
  const cards: Pin[] = [];
  const pointers: { pin: Pin; spot: Point }[] = [];
  for (const pin of pins) {
    if (pin.kind === "cargo") cards.push(pin);
    else if (pin.kind === "workshop") ring.push({ pin, turn: -Math.PI / 2 });
    else {
      const spot = toScreen(pin.kind === "arrow" ? pin.to : pin.at);
      const turn = middle
        ? Math.atan2(spot.y - middle.y, spot.x - middle.x)
        : 0;
      if (pin.kind === "pointer") pointers.push({ pin, spot });
      else if (
        pin.kind === "arrow" ||
        (pin.kind !== "ride" && away(spot) < RING + 40)
      )
        ring.push({ pin, turn });
      else if (pin.kind === "build" || !onScreen(spot))
        free.push({ pin, spot });
      else free.push({ pin, spot: { x: spot.x, y: spot.y + DROP } });
    }
  }

  if (middle) {
    const turns = spread(
      ring.map(({ turn }) => turn),
      RING_GAP,
    );
    const gap = Math.min(RING_GAP, (2 * Math.PI) / Math.max(1, ring.length));
    const reach = Math.max(RING, CHORD / 2 / Math.sin(gap / 2));
    ring.forEach(({ pin }, i) => {
      const turn = turns[i]!;
      const x = middle.x + reach * Math.cos(turn);
      const y = middle.y + reach * Math.sin(turn);
      put(pin, { x, y }, turn);
    });
    taken.push({
      x0: middle.x + TRAIN.x0,
      x1: middle.x + TRAIN.x1,
      y0: middle.y + TRAIN.y0,
      y1: middle.y + TRAIN.y1,
    });
    const box = SIZES.cargo;
    const wide = box.x1 - box.x0 + GAP;
    const tall = box.y1 - box.y0 + GAP;
    const perRow = Math.max(1, Math.floor((width - GAP) / wide));
    const top = middle.y + reach + DISC.y1 + GAP - box.y0;
    cards.forEach((pin, i) => {
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, cards.length - row * perRow);
      const x = middle.x + ((i % perRow) - (inRow - 1) / 2) * wide;
      const spot = { x, y: top + row * tall };
      put(pin, onScreen(middle) ? settle(pin, spot, taken, screen) : spot);
    });
  }

  for (const { pin, spot } of free) {
    const inView = onScreen({ x: spot.x, y: spot.y - DROP });
    put(pin, settle(pin, spot, taken, inView ? screen : null));
  }

  const center = { x: width / 2, y: height / 2 };
  for (const { pin, spot } of pointers) {
    if (onScreen(spot)) {
      put(pin, spot, 0, false);
      continue;
    }
    const turn = Math.atan2(spot.y - center.y, spot.x - center.x);
    const reach = Math.min(
      (center.x - EDGE.x) / Math.abs(Math.cos(turn)),
      (center.y - EDGE.y) / Math.abs(Math.sin(turn)),
    );
    const at = {
      x: center.x + reach * Math.cos(turn),
      y: center.y + reach * Math.sin(turn),
    };
    put(pin, settle(pin, at, taken, screen), turn);
  }
  return placed;
}
