import {
  otherEnd,
  type Board,
  type City,
  type CityId,
  type RegionId,
  type Track,
  type TrackId,
} from "../data/railMap.ts";
import type { TrainPosition } from "../engine/index.ts";

/** In map units, as in rail-map.json. */
export type Point = { x: number; y: number };
export type Rect = { x0: number; y0: number; x1: number; y1: number };
export type Picked =
  { kind: "city"; city: CityId } | { kind: "track"; track: TrackId };

/** Half the width of a city's dot. */
export const CITY_SIZE = 5;
export const LABEL_HEIGHT = 10;
const LETTER_WIDTH = 5.6;
const LABEL_GAP = 6;
export const REGION_NAME_HEIGHT = 12;
const REGION_LETTER_WIDTH = 8.6;
/** Wider at the sides, where city names stick out. */
const BOARD_MARGIN = { x: 100, y: 45 };
/** How far a region's patch reaches past its cities. */
const PATCH_MARGIN = 24;
/** A city never takes a tap further along a track than this. */
const CITY_SHARE = 0.35;

const between = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const gap = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export function endsOf(board: Board, { from, to }: Track): [City, City] {
  return [board.cities.get(from)!, board.cities.get(to)!];
}

export function boundsOf(board: Board): Rect {
  const cities = [...board.cities.values()];
  const xs = cities.map((c) => c.x);
  const ys = cities.map((c) => c.y);
  return {
    x0: Math.min(...xs) - BOARD_MARGIN.x,
    y0: Math.min(...ys) - BOARD_MARGIN.y,
    x1: Math.max(...xs) + BOARD_MARGIN.x,
    y1: Math.max(...ys) + BOARD_MARGIN.y,
  };
}

function gapToLine(p: Point, a: Point, b: Point): number {
  const length = gap(a, b);
  const along = (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y);
  const t = Math.min(1, Math.max(0, along / length ** 2));
  return gap(p, between(a, b, t));
}

/** What a tap at (x, y) means, if anything is within `radius`. */
export function pickAt(
  board: Board,
  x: number,
  y: number,
  radius: number,
): Picked | null {
  const tap = { x, y };
  let track: Track | null = null;
  let trackGap = radius;
  for (const candidate of board.tracks.values()) {
    const [a, b] = endsOf(board, candidate);
    const away = gapToLine(tap, a, b);
    if (away < trackGap) [track, trackGap] = [candidate, away];
  }
  let city: City | null = null;
  let cityGap = radius;
  for (const candidate of board.cities.values()) {
    const away = gap(tap, candidate);
    if (away < cityGap) [city, cityGap] = [candidate, away];
  }
  if (city && track) {
    const [a, b] = endsOf(board, track);
    if (cityGap > CITY_SHARE * gap(a, b)) city = null;
  }
  if (city) return { kind: "city", city: city.id };
  return track && { kind: "track", track: track.id };
}

/** One dot for each space before the far city. */
export function dotsOf(board: Board, track: Track): Point[] {
  const [a, b] = endsOf(board, track);
  return Array.from({ length: track.spaces - 1 }, (_, i) =>
    between(a, b, (i + 1) / track.spaces),
  );
}

export function trainSpot(board: Board, position: TrainPosition): Point {
  if (position.at === "city") {
    const { x, y } = board.cities.get(position.city)!;
    return { x, y };
  }
  const track = board.tracks.get(position.track)!;
  const from = board.cities.get(otherEnd(track, position.to))!;
  const to = board.cities.get(position.to)!;
  return between(from, to, 1 - position.left / track.spaces);
}

/** A smooth outline around a region's cities, in drawing order. */
export function regionPatch(cities: readonly Point[]): Point[] {
  const points = cities
    .flatMap(({ x, y }) =>
      Array.from({ length: 24 }, (_, i) => ({
        x: x + PATCH_MARGIN * Math.cos((i * Math.PI) / 12),
        y: y + PATCH_MARGIN * Math.sin((i * Math.PI) / 12),
      })),
    )
    .toSorted((a, b) => a.x - b.x || a.y - b.y);
  const side = (from: Point[]): Point[] => {
    const hull: Point[] = [];
    for (const p of from) {
      for (;;) {
        const [a, b] = hull.slice(-2);
        if (!a || !b) break;
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
        hull.pop();
      }
      hull.push(p);
    }
    return hull.slice(0, -1);
  };
  return [...side(points), ...side(points.toReversed())];
}

const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) *
  Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** Where the label could go around its city, best looking first. */
function labelOptions({ id, x, y, isCapital }: City): Rect[] {
  const w = id.length * LETTER_WIDTH * (isCapital ? 1.12 : 1);
  const h = LABEL_HEIGHT;
  const near = CITY_SIZE + LABEL_GAP + (isCapital ? 2 : 0);
  const spots: Rect[] = [];
  for (const push of [0, 5, 10, 18])
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 0.8],
      [1, -0.8],
      [-1, 0.8],
      [-1, -0.8],
    ] as const) {
      const cx = x + dx * (near + push + w / 2);
      const cy = y + dy * (near + push + h / 2);
      spots.push({
        x0: cx - w / 2,
        x1: cx + w / 2,
        y0: cy - h / 2,
        y1: cy + h / 2,
      });
    }
  return spots;
}

const cityBlocks = (board: Board): Rect[] =>
  [...board.cities.values()].map(({ x, y }) => ({
    x0: x - CITY_SIZE - 1,
    x1: x + CITY_SIZE + 1,
    y0: y - CITY_SIZE - 1,
    y1: y + CITY_SIZE + 1,
  }));

/** Points along every track, to steer names away from the lines. */
const linePoints = (board: Board): Point[] =>
  [...board.tracks.values()].flatMap((track) => {
    const [a, b] = endsOf(board, track);
    const count = Math.ceil(gap(a, b) / 4);
    return Array.from({ length: count + 1 }, (_, i) =>
      between(a, b, i / count),
    );
  });

/** How bad a spot is for a name. */
function clutter(spot: Rect, taken: Rect[], line: Point[]): number {
  const hits = taken.reduce((sum, other) => sum + overlap(spot, other), 0);
  const crossed = line.filter(
    ({ x, y }) => x > spot.x0 && x < spot.x1 && y > spot.y0 && y < spot.y1,
  ).length;
  return (hits > 0 ? 1000 + hits : 0) + crossed * 3;
}

/** One rectangle for each city's name, clear of cities and other names. */
export function labelSpots(board: Board): Map<CityId, Rect> {
  const cities = [...board.cities.values()];
  const blocks = cityBlocks(board);
  const line = linePoints(board);
  const placed = new Map<CityId, Rect>();
  const byImportance = cities.toSorted(
    (a, b) => Number(b.isCapital) - Number(a.isCapital),
  );
  for (const city of byImportance) {
    let best: Rect | null = null;
    let least = Infinity;
    labelOptions(city).forEach((spot, order) => {
      const taken = [...blocks, ...placed.values()];
      const cost = clutter(spot, taken, line) + order * 0.4;
      if (cost < least) [best, least] = [spot, cost];
    });
    placed.set(city.id, best!);
  }
  return placed;
}

/** Where each region's name goes: near its middle, in the clearest gap. */
export function regionNameSpots(
  board: Board,
  labels: ReadonlyMap<CityId, Rect>,
): Map<RegionId, Rect> {
  const line = linePoints(board);
  const taken = [...cityBlocks(board), ...labels.values()];
  const names = new Map<RegionId, Rect>();
  for (const region of board.regions) {
    const cities = board.citiesByRegion
      .get(region)!
      .map((city) => board.cities.get(city)!);
    const xs = cities.map((c) => c.x);
    const ys = cities.map((c) => c.y);
    const middle = {
      x: (Math.min(...xs) + Math.max(...xs)) / 2,
      y: (Math.min(...ys) + Math.max(...ys)) / 2,
    };
    const w = region.length * REGION_LETTER_WIDTH;
    const h = REGION_NAME_HEIGHT;
    let best: Rect | null = null;
    let least = Infinity;
    for (let y = Math.min(...ys) - 30; y <= Math.max(...ys) + 30; y += 8)
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 8) {
        const spot = {
          x0: x - w / 2,
          x1: x + w / 2,
          y0: y - h / 2,
          y1: y + h / 2,
        };
        const cost = clutter(spot, taken, line) + gap({ x, y }, middle) * 0.15;
        if (cost < least) [best, least] = [spot, cost];
      }
    names.set(region, best!);
    taken.push(best!);
  }
  return names;
}
