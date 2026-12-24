import {
  boardFor,
  otherEnd,
  type Board,
  type CityId,
  type RegionId,
  type TrackId,
} from "../data/railMap.ts";
import type { GameState, PlayerId } from "./types.ts";

export function boardOf(state: GameState): Board {
  return boardFor(state.players.length);
}

export function ownerOf(state: GameState, track: TrackId): PlayerId | null {
  return Object.hasOwn(state.owners, track) ? state.owners[track]! : null;
}

export function tracksOf(state: GameState, player: PlayerId): TrackId[] {
  return Object.entries(state.owners)
    .filter(([, owner]) => owner === player)
    .map(([track]) => Number(track));
}

/** Home plus both ends of every own track. */
export function networkOf(state: GameState, player: PlayerId): Set<CityId> {
  const { tracks } = boardOf(state);
  const home = state.players.find((p) => p.id === player)?.home;
  const cities = new Set<CityId>(home ? [home] : []);
  for (const id of tracksOf(state, player)) {
    const { from, to } = tracks.get(id)!;
    cities.add(from).add(to);
  }
  return cities;
}

/** Any track, any owner. */
export function hasRail(state: GameState, city: CityId): boolean {
  const tracks = boardOf(state).tracksAt.get(city) ?? [];
  return tracks.some((track) => ownerOf(state, track) !== null);
}

/** Labels every city; two share a label when usable track links them. */
function pieces(
  board: Board,
  usable: (track: TrackId) => boolean,
): Map<CityId, CityId> {
  const labels = new Map<CityId, CityId>();
  for (const start of board.cities.keys()) {
    if (labels.has(start)) continue;
    labels.set(start, start);
    const queue = [start];
    for (const city of queue) {
      for (const id of board.tracksAt.get(city)!) {
        if (!usable(id)) continue;
        const next = otherEnd(board.tracks.get(id)!, city);
        if (labels.has(next)) continue;
        labels.set(next, start);
        queue.push(next);
      }
    }
  }
  return labels;
}

/** Every city a train could ride to from here, itself included. */
export function linkedCities(state: GameState, from: CityId): Set<CityId> {
  const labels = pieces(
    boardOf(state),
    (track) => ownerOf(state, track) !== null,
  );
  const label = labels.get(from);
  return new Set([...labels.keys()].filter((id) => labels.get(id) === label));
}

/** 0 to 2 land grants, for a track not built yet. */
export function grantFor(state: GameState, track: TrackId): number {
  const { from, to } = boardOf(state).tracks.get(track)!;
  const newCities = [from, to].filter((city) => !hasRail(state, city));
  return newCities.length * state.rules.landGrant;
}

/**
 * Label of the piece with the most capitals, then the most cities, then the
 * first in board order.
 */
function mainPiece(board: Board, labels: Map<CityId, CityId>): CityId {
  const sizes = new Map<CityId, { capitals: number; cities: number }>();
  for (const [city, label] of labels) {
    const size = sizes.get(label) ?? { capitals: 0, cities: 0 };
    size.capitals += Number(board.cities.get(city)!.isCapital);
    size.cities++;
    sizes.set(label, size);
  }
  const [first] = [...sizes].toSorted(
    ([, a], [, b]) => b.capitals - a.capitals || b.cities - a.cities,
  );
  return first![0];
}

/** Regions settled on the main network, as if `extraTrack` were also built. */
export function settledRegions(
  state: GameState,
  extraTrack?: TrackId,
): RegionId[] {
  const board = boardOf(state);
  const labels = pieces(
    board,
    (track) => track === extraTrack || ownerOf(state, track) !== null,
  );
  const main = mainPiece(board, labels);
  return board.regions.filter((region) => {
    const cities = board.citiesByRegion.get(region)!;
    const linked = cities.filter((city) => labels.get(city) === main);
    return (
      labels.get(cities[0]!) === main &&
      linked.length >= state.rules.settledCities
    );
  });
}

/** As if `extraTrack` were also built. */
export function allSettled(state: GameState, extraTrack?: TrackId): boolean {
  const settled = settledRegions(state, extraTrack);
  return settled.length === boardOf(state).regions.length;
}

/** Regions whose cities the player's own track links. */
export function connectedRegions(
  state: GameState,
  player: PlayerId,
): RegionId[] {
  const board = boardOf(state);
  const labels = pieces(board, (track) => ownerOf(state, track) === player);
  return board.regions.filter((region) => {
    const cities = board.citiesByRegion.get(region)!;
    return cities.every((city) => labels.get(city) === labels.get(cities[0]!));
  });
}
