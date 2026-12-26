import {
  highwayAt,
  SPOTS,
  spotAt,
  STRETCHES,
  type HighwayId,
  type Point,
  type Spot,
  type SpotId,
} from "../data/highwayMap.ts";
import type { Rect } from "./layout.ts";

/** Named places are easier to hit than the dots between them. */
const EASE: Record<Spot["kind"], number> = { city: 0.5, junction: 0.7, dot: 1 };

/** The place a tap at `point` means, if any is within `radius`. */
export function pickAt({ x, y }: Point, radius: number): SpotId | null {
  let best: SpotId | null = null;
  let least = Infinity;
  for (const spot of SPOTS.values()) {
    const away = Math.hypot(spot.x - x, spot.y - y);
    if (away > radius || away * EASE[spot.kind] >= least) continue;
    [best, least] = [spot.id, away * EASE[spot.kind]];
  }
  return best;
}

export function boundsOf(points: Iterable<Point>): Rect {
  const all = [...points];
  const xs = all.map((p) => p.x);
  const ys = all.map((p) => p.y);
  return {
    x0: Math.min(...xs),
    y0: Math.min(...ys),
    x1: Math.max(...xs),
    y1: Math.max(...ys),
  };
}

const lines = new Map<string, readonly Point[]>();
for (const { spots, lines: parts } of STRETCHES)
  parts.forEach((line, i) => lines.set(`${spots[i]} ${spots[i + 1]}`, line));

/** The road from one spot to the next, in that direction. */
export function lineBetween(from: SpotId, to: SpotId): readonly Point[] {
  const line = lines.get(`${from} ${to}`);
  if (line) return line;
  const back = lines.get(`${to} ${from}`);
  return back ? back.toReversed() : [spotAt(from), spotAt(to)];
}

/** The line of road along these spots. */
export const lineAlong = (spots: readonly SpotId[]): Point[] =>
  spots
    .slice(1)
    .flatMap((to, i) => lineBetween(spots[i]!, to).slice(i === 0 ? 0 : 1));

export const linesOf = (highway: HighwayId): Point[][] =>
  highwayAt(highway).pieces.map(lineAlong);

/** `line` moved sideways, for roads that run side by side. */
export function beside(line: readonly Point[], by: number): Point[] {
  if (by === 0) return [...line];
  return line.map((point, i) => {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(line.length - 1, i + 1)]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return {
      x: point.x - ((b.y - a.y) / length) * by,
      y: point.y + ((b.x - a.x) / length) * by,
    };
  });
}
