import {
  HIGHWAYS,
  spotAt,
  type CityId,
  type HighwayId,
  type SpotId,
} from "../data/highwayMap.ts";
import type { GameState, PlayerId } from "./types.ts";

/** A cannonball run goes from one to the other. */
export const RUN_ENDS: readonly [CityId, CityId] = ["Los Angeles", "New York"];

export const ownerOf = (state: GameState, id: HighwayId): PlayerId | null =>
  state.owners[id] ?? null;

export const highwaysOf = (state: GameState, player: PlayerId): HighwayId[] =>
  [...HIGHWAYS.keys()].filter((id) => state.owners[id] === player);

export const unsold = (state: GameState): HighwayId[] =>
  [...HIGHWAYS.keys()].filter((id) => state.owners[id] === undefined);

export const allSold = (state: GameState): boolean =>
  Object.keys(state.owners).length === HIGHWAYS.size;

/** `to` is null for the bank, and the player's own id when it is free. */
export type Night = { highway: HighwayId; to: PlayerId | null; price: number };

/**
 * The ways to spend a night at `spot`: free on a highway of your own, else one
 * for each owner who could be paid.
 */
export function nightsAt(
  state: GameState,
  player: PlayerId,
  spot: SpotId,
): Night[] {
  const { highways } = spotAt(spot);
  const own = highways.find((id) => state.owners[id] === player);
  if (own) return [{ highway: own, to: player, price: 0 }];
  const nights = new Map<PlayerId | null, Night>();
  for (const highway of highways) {
    const to = ownerOf(state, highway);
    if (!nights.has(to))
      nights.set(to, { highway, to, price: state.rules.nightPrice });
  }
  return [...nights.values()];
}
