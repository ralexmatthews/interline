import type { Board, RegionId } from "../data/railMap.ts";
import { regionPatch, type Point } from "./geometry.ts";

/** A region's name, sized to a tilted box. `turn` is clockwise. */
export type NameSpot = {
  lines: string[];
  at: Point;
  turn: number;
  /** Height of the letters' line, in map units. */
  size: number;
  width: number;
  height: number;
};

/** The rest is in letter heights. */
const LETTER = 0.74;
export const LINE = 0.9;
/** The cargo symbol beside the name, and the gap before it. */
export const SYMBOL = 1.05;
export const SYMBOL_GAP = 0.22;

/** Kept clear inside the edge of a region's patch, in map units. */
const MARGIN = 4;
/** Between the points checked. */
const CELL = 4;
/** Between the places tried. */
const STEP = 6;
/** Keeps the names much alike. */
const BIGGEST = 24;
/** Share of its size a tilted name loses when compared with a level one. */
const TILT_COST = 0.46;
/** In degrees, level first. */
const TILTS = [
  0,
  ...Array.from({ length: 15 }, (_, i) =>
    [-5, 5].map((d) => d * (i + 1)),
  ).flat(),
];

const boxFor = (lines: string[]) => ({
  width:
    Math.max(...lines.map((line) => line.length)) * LETTER +
    SYMBOL_GAP +
    SYMBOL,
  height: Math.max(SYMBOL, lines.length * LINE),
});

/** On one line, or broken after the first word. */
function layouts(region: RegionId): string[][] {
  const name = region.toUpperCase();
  const words = name.match(/[^ /]+\/?/g)!;
  return words.length === 2 ? [[name], words] : [[name]];
}

/** How far inside a patch a point is. Negative is outside. */
const depthIn = (patch: Point[], { x, y }: Point): number =>
  Math.min(
    ...patch.map((a, i) => {
      const b = patch[(i + 1) % patch.length]!;
      const cross = (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x);
      return cross / Math.hypot(b.x - a.x, b.y - a.y);
    }),
  );

/** The biggest name that stays inside each region, near its middle. */
export function regionNameSpots(
  board: Board,
  onLand: (point: Point) => boolean = () => true,
): Map<RegionId, NameSpot> {
  const patches = new Map(
    board.regions.map((region) => [
      region,
      regionPatch(
        board.citiesByRegion.get(region)!.map((id) => board.cities.get(id)!),
      ),
    ]),
  );
  return new Map(
    board.regions.map((region) => {
      const patch = patches.get(region)!;
      const others = board.regions
        .filter((other) => other !== region)
        .map((other) => patches.get(other)!);
      return [region, fit(region, patch, others, onLand)];
    }),
  );
}

function fit(
  region: RegionId,
  patch: Point[],
  others: Point[][],
  onLand: (point: Point) => boolean,
): NameSpot {
  const xs = patch.map((p) => p.x);
  const ys = patch.map((p) => p.y);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];

  const across = Math.ceil((x1 - x0) / CELL) + 1;
  const down = Math.ceil((y1 - y0) / CELL) + 1;
  const free = Array.from({ length: across * down }, (_, i) => {
    const point = {
      x: x0 + (i % across) * CELL,
      y: y0 + Math.floor(i / across) * CELL,
    };
    return (
      depthIn(patch, point) >= MARGIN &&
      others.every((other) => depthIn(other, point) < 0) &&
      onLand(point)
    );
  });
  const isFree = (x: number, y: number): boolean => {
    const [col, row] = [
      Math.round((x - x0) / CELL),
      Math.round((y - y0) / CELL),
    ];
    if (col < 0 || row < 0 || col >= across || row >= down) return false;
    return free[row * across + col]!;
  };

  const places: Point[] = [];
  for (let y = y0; y <= y1; y += STEP)
    for (let x = x0; x <= x1; x += STEP)
      if (isFree(x, y)) places.push({ x, y });
  const middle = {
    x: places.reduce((sum, p) => sum + p.x, 0) / places.length,
    y: places.reduce((sum, p) => sum + p.y, 0) / places.length,
  };

  let best: NameSpot | null = null;
  let most = 0;
  for (const lines of layouts(region)) {
    const box = boxFor(lines);
    for (const degrees of TILTS) {
      const turn = (degrees * Math.PI) / 180;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const fits = (at: Point, size: number): boolean => {
        const [w, h] = [box.width * size, box.height * size];
        const isFreeAt = (i: number, j: number): boolean => {
          const [dx, dy] = [(i - 0.5) * w, (j - 0.5) * h];
          return isFree(at.x + dx * cos - dy * sin, at.y + dx * sin + dy * cos);
        };
        // The corners rule out most places.
        if (![0, 1].every((i) => [0, 1].every((j) => isFreeAt(i, j))))
          return false;
        const cols = Math.ceil(w / CELL);
        const rows = Math.ceil(h / CELL);
        for (let i = 0; i <= cols; i++)
          for (let j = 0; j <= rows; j++)
            if (!isFreeAt(i / cols, j / rows)) return false;
        return true;
      };
      const level =
        degrees === 0 ? 1 : 1 - TILT_COST - Math.abs(degrees) / 2000;
      for (const at of places) {
        const off = Math.hypot(at.x - middle.x, at.y - middle.y);
        const worth = level * (1 - off / 150);
        if (worth <= 0) continue;
        // Most places cannot beat the best, which one check shows.
        let size = most / worth + 0.25;
        if (size > BIGGEST || !fits(at, size)) continue;
        while (size + 0.25 <= BIGGEST && fits(at, size + 0.25)) size += 0.25;
        most = size * worth;
        const [width, height] = [box.width * size, box.height * size];
        best = { lines, at, turn, size, width, height };
      }
    }
  }
  if (!best) throw new Error(`No room for the name of ${region}`);
  return best;
}
