import { highwaysOf } from "./highways.ts";
import type { GameState, PlayerId } from "./types.ts";

const playerIn = (state: GameState, id: PlayerId) =>
  state.players.find((player) => player.id === id)!;

/** Cash, plus a flat amount for each highway. */
export const scoreOf = (state: GameState, player: PlayerId): number =>
  playerIn(state, player).cash +
  highwaysOf(state, player).length * state.rules.scorePerHighway;

/** In turn order; more than one only on a full tie. */
export function winnersOf(state: GameState): PlayerId[] {
  let winners: PlayerId[] = [];
  let best: number[] = [];
  for (const { id, delivered } of state.players) {
    const rank = [scoreOf(state, id), highwaysOf(state, id).length, delivered];
    // The first difference decides.
    const lead = rank.map((n, i) => n - (best[i] ?? -1)).find((d) => d !== 0);
    if (lead === undefined) winners.push(id);
    else if (lead > 0) [winners, best] = [[id], rank];
  }
  return winners;
}
