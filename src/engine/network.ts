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

/** As if `extraTrack` were also built. */
export function allSettled(state: GameState, extraTrack?: TrackId): boolean {
  const board = boardOf(state);
  const labels = pieces(
    board,
    (track) => track === extraTrack || ownerOf(state, track) !== null,
  );
  const main = labels.get(board.citiesByRegion.get(board.regions[0]!)![0]!);
  return board.regions.every((region) => {
    const cities = board.citiesByRegion.get(region)!;
    const linked = cities.filter((city) => labels.get(city) === main);
    return (
      labels.get(cities[0]!) === main &&
      linked.length >= state.rules.settledCities
    );
  });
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
