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
/**
 * Covers a name and the cargo row under it. `align` is how they sit in the
 * rectangle, so that they hug their city.
 */
export type LabelSpot = Rect & { align: "left" | "center" | "right" };
export type Picked =
  { kind: "city"; city: CityId } | { kind: "track"; track: TrackId };

/** Half the width of a city's dot. */
export const CITY_SIZE = 5;
/** The same for a capital, which is drawn bigger. */
export const CAPITAL_SIZE = 7;
export const LABEL_HEIGHT = 10;
/** What a city makes and wants, drawn under its name. */
export const CARGO_ROW_HEIGHT = 9;
export const CARGO_ROW_WIDTH = 44;
const LETTER_WIDTH = 5.6;
/** Between a city's dot and its name. */
const LABEL_GAP = 2.5;
/** A name this close to another city's dot starts to look like that city's. */
const CLEAR_OF_OTHERS = 12;
const MAX_PASSES = 20;
/** For each part of a region's name that is over water. */
const WET_COST = 60;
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

/** Trains sharing a place stand this far apart. */
const TRAIN_WIDTH = 20;

/** Where each player's trains are drawn, side by side when they meet. */
export function trainSpots(
  board: Board,
  players: readonly { trains: readonly { position: TrainPosition }[] }[],
): Point[][] {
  const spots = players.map(({ trains }) =>
    trains.map(({ position }) => trainSpot(board, position)),
  );
  const all = spots.flat();
  const same = (a: Point) => (b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < 1;
  return spots.map((row) =>
    row.map((spot) => {
      const here = all.filter(same(spot));
      const place = here.indexOf(spot) - (here.length - 1) / 2;
      return { x: spot.x + place * TRAIN_WIDTH, y: spot.y };
    }),
  );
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

const cityRadius = ({ isCapital }: City): number =>
  isCapital ? CAPITAL_SIZE : CITY_SIZE;

/** From the edge of a city's dot to a rectangle. */
const gapToCity = (city: City, { x0, x1, y0, y1 }: Rect): number =>
  Math.hypot(
    Math.max(x0 - city.x, 0, city.x - x1),
    Math.max(y0 - city.y, 0, city.y - y1),
  ) - cityRadius(city);

/** Where a name could go, always right next to its city, best looking first. */
function labelOptions(city: City): LabelSpot[] {
  const { id, x, y, isCapital } = city;
  const name = id.length * LETTER_WIDTH * (isCapital ? 1.12 : 1);
  const w = Math.max(name, CARGO_ROW_WIDTH);
  const h = LABEL_HEIGHT + CARGO_ROW_HEIGHT;
  const spots: LabelSpot[] = [];
  const add = (x0: number, y0: number, align: LabelSpot["align"]) =>
    spots.push({ x0, y0, x1: x0 + w, y1: y0 + h, align });
  const away = cityRadius(city) + LABEL_GAP;
  for (const slide of [0, -3, 3, -6, 6]) {
    add(x + away, y + slide - h / 2, "left");
    add(x - away - w, y + slide - h / 2, "right");
  }
  for (const y0 of [y - away - h, y + away]) {
    add(x - CITY_SIZE, y0, "left");
    add(x + CITY_SIZE - w, y0, "right");
    add(x - w / 2, y0, "center");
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

type Line = [Point, Point];
const linesOf = (board: Board): Line[] =>
  [...board.tracks.values()].map((track) => endsOf(board, track));

/** How much of a line runs through a rectangle. */
function crossing({ x0, x1, y0, y1 }: Rect, [a, b]: Line): number {
  let start = 0;
  let end = 1;
  for (const [from, to, low, high] of [
    [a.x, b.x, x0, x1],
    [a.y, b.y, y0, y1],
  ] as const) {
    if (Math.max(from, to) <= low || Math.min(from, to) >= high) return 0;
    if (from === to) continue;
    const [t, u] = [(low - from) / (to - from), (high - from) / (to - from)];
    start = Math.max(start, Math.min(t, u));
    end = Math.min(end, Math.max(t, u));
  }
  return Math.max(0, end - start) * gap(a, b);
}

const collisions = (spot: Rect, taken: Rect[]): number => {
  const hits = taken.reduce((sum, other) => sum + overlap(spot, other), 0);
  return hits > 0 ? 1000 + hits : 0;
};

/** How bad a spot is for a name. */
const clutter = (spot: Rect, taken: Rect[], lines: Line[]): number =>
  collisions(spot, taken) +
  lines.reduce((sum, line) => sum + crossing(spot, line), 0) * 0.75;

/** How easily a name could be read as belonging to another city. */
const confusion = (city: City, spot: Rect, cities: City[]): number =>
  cities
    .filter((other) => other !== city)
    .reduce(
      (sum, other) =>
        sum + Math.max(0, CLEAR_OF_OTHERS - gapToCity(other, spot)) * 3,
      0,
    );

/** One spot for each city's name: beside it, clear of cities and other names. */
export function labelSpots(board: Board): Map<CityId, LabelSpot> {
  const cities = [...board.cities.values()];
  const blocks = cityBlocks(board);
  const lines = linesOf(board);
  const options = new Map(
    cities.map((city) => [
      city.id,
      labelOptions(city).map((spot, order) => ({
        spot,
        cost:
          clutter(spot, blocks, lines) +
          confusion(city, spot, cities) +
          order * 0.4,
      })),
    ]),
  );
  const placed = new Map<CityId, LabelSpot>();
  const place = (id: CityId): boolean => {
    const before = placed.get(id);
    placed.delete(id);
    const others = [...placed.values()];
    let best = before;
    let least = Infinity;
    for (const { spot, cost } of options.get(id)!) {
      const total = cost + collisions(spot, others);
      if (total < least) [best, least] = [spot, total];
    }
    placed.set(id, best!);
    return best !== before;
  };
  const order = cities
    .toSorted((a, b) => Number(b.isCapital) - Number(a.isCapital))
    .map(({ id }) => id);
  for (let pass = 0; pass < MAX_PASSES; pass++)
    if (!order.map(place).includes(true)) break;
  return placed;
}

/** Where each region's name goes: near its middle, in the clearest gap. */
export function regionNameSpots(
  board: Board,
  labels: ReadonlyMap<CityId, Rect>,
  onLand: (point: Point) => boolean = () => true,
): Map<RegionId, Rect> {
  const lines = linesOf(board);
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
        const wet = [-w / 2, -w / 4, 0, w / 4, w / 2].filter(
          (dx) => !onLand({ x: x + dx, y }),
        ).length;
        const cost =
          clutter(spot, taken, lines) +
          gap({ x, y }, middle) * 0.15 +
          wet * WET_COST;
        if (cost < least) [best, least] = [spot, cost];
      }
    names.set(region, best!);
    taken.push(best!);
  }
  return names;
}
