import data from "../../data/rail-map.json" with { type: "json" };

export type CityId = string;
export type RegionId = string;
/** Index into rail-map.json `tracks`. */
export type TrackId = number;
export const CARGOS = ["grain", "coal", "oil", "logs"] as const;
export type Cargo = (typeof CARGOS)[number];
export type City = {
  id: CityId;
  region: RegionId;
  isCapital: boolean;
  makes: Cargo;
  x: number;
  y: number;
};
export type Track = { id: TrackId; from: CityId; to: CityId; spaces: number };
export type Board = {
  regions: readonly RegionId[];
  cities: ReadonlyMap<CityId, City>;
  /** Capital first. */
  citiesByRegion: ReadonlyMap<RegionId, readonly CityId[]>;
  specialties: ReadonlyMap<RegionId, Cargo | null>;
  /** Only tracks in play. */
  tracks: ReadonlyMap<TrackId, Track>;
  tracksAt: ReadonlyMap<CityId, readonly TrackId[]>;
};

type MapData = {
  regions: Record<
    string,
    {
      capital: string;
      specialty: Cargo | null;
      cities: Record<string, { x: number; y: number; makes: Cargo }>;
    }
  >;
  tracks: { from: string; to: string; spaces: number }[];
  boards: Record<string, string[]>;
};
// JSON types cargos as plain strings.
const map = data as MapData;

/** Of everything a saved game depends on. Where cities are drawn is left out. */
export function fingerprint({ regions, tracks, boards }: MapData): string {
  const text = JSON.stringify([
    Object.entries(regions).map(([region, { capital, specialty, cities }]) => [
      region,
      capital,
      specialty,
      Object.entries(cities).map(([city, { makes }]) => [city, makes]),
    ]),
    tracks.map(({ from, to, spaces }) => [from, to, spaces]),
    boards,
  ]);
  // FNV-1a
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++)
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, "0");
}

let ownFingerprint: string | undefined;

/** For the map in this version of the game. */
export function mapFingerprint(): string {
  return (ownFingerprint ??= fingerprint(map));
}

type Distances = Map<CityId, Map<CityId, number>>;

const boards = new Map<number, Board>();
const distancesOf = new WeakMap<Board, Distances>();

export function boardFor(players: number): Board {
  const cached = boards.get(players);
  if (cached) return cached;
  const regions = map.boards[players];
  if (!regions) throw new RangeError(`No board for ${players} players`);

  const cities = new Map<CityId, City>();
  const citiesByRegion = new Map<RegionId, CityId[]>();
  const specialties = new Map<RegionId, Cargo | null>();
  for (const region of regions) {
    const { capital, specialty, cities: inRegion } = map.regions[region]!;
    specialties.set(region, specialty);
    const ids = Object.keys(inRegion).sort(
      (a, b) => Number(b === capital) - Number(a === capital),
    );
    citiesByRegion.set(region, ids);
    for (const id of ids) {
      const { x, y, makes } = inRegion[id]!;
      cities.set(id, { id, region, isCapital: id === capital, makes, x, y });
    }
  }

  const tracks = new Map<TrackId, Track>();
  const tracksAt = new Map<CityId, TrackId[]>(
    [...cities.keys()].map((city) => [city, []]),
  );
  map.tracks.forEach(({ from, to, spaces }, id) => {
    if (!cities.has(from) || !cities.has(to)) return;
    tracks.set(id, { id, from, to, spaces });
    tracksAt.get(from)!.push(id);
    tracksAt.get(to)!.push(id);
  });

  const board = {
    regions,
    cities,
    citiesByRegion,
    specialties,
    tracks,
    tracksAt,
  };
  distancesOf.set(board, shortestDistances(board));
  boards.set(players, board);
  return board;
}

/** Floyd-Warshall. */
function shortestDistances({ cities, tracks }: Board): Distances {
  const ids = [...cities.keys()];
  const dist: Distances = new Map(ids.map((a) => [a, new Map([[a, 0]])]));
  for (const { from, to, spaces } of tracks.values()) {
    dist.get(from)!.set(to, spaces);
    dist.get(to)!.set(from, spaces);
  }
  for (const via of ids) {
    const fromVia = dist.get(via)!;
    for (const a of ids) {
      const fromA = dist.get(a)!;
      const toVia = fromA.get(via);
      if (toVia === undefined) continue;
      for (const [b, rest] of fromVia) {
        if (toVia + rest < (fromA.get(b) ?? Infinity))
          fromA.set(b, toVia + rest);
      }
    }
  }
  return dist;
}

/** Shortest distance in spaces. */
export function distance(board: Board, a: CityId, b: CityId): number {
  const spaces = distancesOf.get(board)?.get(a)?.get(b);
  if (spaces === undefined) throw new RangeError(`No route from ${a} to ${b}`);
  return spaces;
}

export function otherEnd(track: Track, city: CityId): CityId {
  return track.from === city ? track.to : track.from;
}

export function trackBetween(
  board: Board,
  a: CityId,
  b: CityId,
): Track | undefined {
  for (const id of board.tracksAt.get(a) ?? []) {
    const track = board.tracks.get(id)!;
    if (otherEnd(track, a) === b) return track;
  }
  return undefined;
}
