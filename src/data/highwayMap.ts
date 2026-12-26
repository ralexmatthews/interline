import data from "../../data/highway-map.json" with { type: "json" };

export type CityId = string;
/** "I-70", "US-2", "I-76 West", ... */
export type HighwayId = string;
/** A place a truck can stand. Cities and junctions go by name, dots by
 * stretch and step: "12.3". */
export type SpotId = string;
/** In map units, as in highway-map.json. */
export type Point = { x: number; y: number };
export type Spot = Point & {
  id: SpotId;
  kind: "city" | "junction" | "dot";
  /** Every highway here. More than one where they meet or share a stretch. */
  highways: readonly HighwayId[];
  /** One dot away. */
  next: readonly SpotId[];
};
/** The road between two named places, with no other in between. */
export type Stretch = {
  id: number;
  highways: readonly HighwayId[];
  /** Both ends and the dots between them. */
  spots: readonly SpotId[];
  /** The line from each spot to the next, so one shorter than `spots`. */
  lines: readonly (readonly Point[])[];
};
export type Highway = {
  id: HighwayId;
  dots: number;
  /** The other highways it meets. */
  meets: readonly HighwayId[];
  /** Its spots in order. I-59 and US-95 are in two pieces, the rest in one. */
  pieces: readonly (readonly SpotId[])[];
  stretches: readonly number[];
};

type Place = { x: number; y: number };
type MapData = {
  cities: Record<string, Place>;
  junctions: Record<string, Place>;
  highways: Record<
    string,
    { from: string; to: string; dots: number; shape: number[][] }[]
  >;
};
const map: MapData = data;

/** Cuts a line into `parts` of the same length. */
export function cutLine(line: readonly Point[], parts: number): Point[][] {
  const at = [0];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    at.push(at[i - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = at.at(-1)!;
  const pointAt = (along: number): Point => {
    const i = Math.max(
      1,
      at.findIndex((d) => d >= along),
    );
    const [a, b] = [line[i - 1]!, line[i]!];
    const t = (along - at[i - 1]!) / (at[i]! - at[i - 1]! || 1);
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  };
  const cuts = Array.from({ length: parts + 1 }, (_, i) =>
    i === 0
      ? line[0]!
      : i === parts
        ? line.at(-1)!
        : pointAt((length * i) / parts),
  );
  return cuts.slice(1).map((end, i) => {
    const [low, high] = [(length * i) / parts, (length * (i + 1)) / parts];
    const inside = line.filter((_, k) => at[k]! > low && at[k]! < high);
    return [cuts[i]!, ...inside, end];
  });
}

function build({ cities, junctions, highways }: MapData) {
  type Draft = {
    -readonly [K in keyof Spot]: Spot[K] extends readonly string[]
      ? string[]
      : Spot[K];
  };
  const spots = new Map<SpotId, Draft>();
  const add = (id: SpotId, kind: Spot["kind"], { x, y }: Point) =>
    spots.set(id, { id, kind, x, y, highways: [], next: [] });
  for (const [id, at] of Object.entries(cities)) add(id, "city", at);
  for (const [id, at] of Object.entries(junctions)) add(id, "junction", at);

  const stretches: (Stretch & { highways: HighwayId[] })[] = [];
  const byEnds = new Map<string, number>();
  const roads = new Map<HighwayId, Highway>();
  for (const [highway, parts] of Object.entries(highways)) {
    const pieces: SpotId[][] = [];
    const own: number[] = [];
    for (const { from, to, dots, shape } of parts) {
      const ends = [from, to].sort().join("|");
      let id = byEnds.get(ends);
      if (id === undefined) {
        id = stretches.length;
        byEnds.set(ends, id);
        const line = shape.map(([x, y]) => ({ x: x!, y: y! }));
        const lines = cutLine(line, dots);
        const inner = lines.slice(1).map(([start], i) => {
          const dot = `${id}.${i + 1}`;
          add(dot, "dot", start!);
          return dot;
        });
        const along = [from, ...inner, to];
        stretches.push({ id, highways: [], spots: along, lines });
        along.slice(1).forEach((spot, i) => {
          spots.get(spot)!.next.push(along[i]!);
          spots.get(along[i]!)!.next.push(spot);
        });
      }
      const stretch = stretches[id]!;
      stretch.highways.push(highway);
      own.push(id);
      const along =
        stretch.spots[0] === from ? stretch.spots : stretch.spots.toReversed();
      const last = pieces.at(-1);
      if (last?.at(-1) === from) last.push(...along.slice(1));
      else pieces.push([...along]);
      for (const spot of along) {
        const here = spots.get(spot)!.highways;
        if (!here.includes(highway)) here.push(highway);
      }
    }
    const total = pieces.reduce((sum, piece) => sum + piece.length - 1, 0);
    roads.set(highway, {
      id: highway,
      dots: total,
      meets: [],
      pieces,
      stretches: own,
    });
  }
  for (const [id, road] of roads) {
    const near = new Set(
      road.pieces.flat().flatMap((spot) => spots.get(spot)!.highways),
    );
    near.delete(id);
    roads.set(id, { ...road, meets: [...near] });
  }
  return { spots: spots as ReadonlyMap<SpotId, Spot>, stretches, roads };
}

const built = build(map);

export const CITIES: readonly CityId[] = Object.keys(map.cities);
export const SPOTS = built.spots;
export const STRETCHES: readonly Stretch[] = built.stretches;
export const HIGHWAYS: ReadonlyMap<HighwayId, Highway> = built.roads;

export function spotAt(id: SpotId): Spot {
  const spot = SPOTS.get(id);
  if (!spot) throw new RangeError(`There is no spot ${id}`);
  return spot;
}

export function highwayAt(id: HighwayId): Highway {
  const highway = HIGHWAYS.get(id);
  if (!highway) throw new RangeError(`There is no highway ${id}`);
  return highway;
}

export const isCity = (id: SpotId): boolean => SPOTS.get(id)?.kind === "city";

/** Every spot has a number too, for fast lookups. */
export const SPOT_IDS: readonly SpotId[] = [...SPOTS.keys()];
const numbers = new Map(SPOT_IDS.map((id, i) => [id, i]));
const nextNumbers = SPOT_IDS.map((id) =>
  SPOTS.get(id)!.next.map((other) => numbers.get(other)!),
);
export function numberOf(id: SpotId): number {
  const number = numbers.get(id);
  if (number === undefined) throw new RangeError(`There is no spot ${id}`);
  return number;
}
export const nextTo = (spot: number): readonly number[] => nextNumbers[spot]!;

const distances = new Map<number, Int16Array>();

/** Dots from one spot to every other, by spot number. */
export function distancesFrom(id: SpotId): Int16Array {
  const start = numberOf(id);
  const known = distances.get(start);
  if (known) return known;
  const dots = new Int16Array(SPOT_IDS.length).fill(-1);
  dots[start] = 0;
  const queue = [start];
  for (const spot of queue)
    for (const other of nextNumbers[spot]!)
      if (dots[other] === -1) {
        dots[other] = dots[spot]! + 1;
        queue.push(other);
      }
  distances.set(start, dots);
  return dots;
}

/** The shortest way, in dots. */
export const distance = (a: SpotId, b: SpotId): number =>
  distancesFrom(a)[numberOf(b)]!;

/** Of everything a saved game depends on. Where things are drawn is left out. */
export function fingerprint({ cities, highways }: MapData): string {
  const text = JSON.stringify([
    Object.keys(cities),
    Object.entries(highways).map(([id, parts]) => [
      id,
      parts.map(({ from, to, dots }) => [from, to, dots]),
    ]),
  ]);
  // FNV-1a
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, "0");
}

let ownFingerprint: string | undefined;

/** For the map in this version of the game. */
export const mapFingerprint = (): string =>
  (ownFingerprint ??= fingerprint(map));
