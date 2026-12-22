import {
  boardFor,
  type Board,
  type CityId,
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
