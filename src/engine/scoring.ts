import { connectedRegions } from "./network.ts";
import type { GameState, Player, PlayerId } from "./types.ts";

function points(state: GameState, player: Player, regions: number): number {
  const { cashPerPoint, pointsPerRegion } = state.rules;
  return Math.floor(player.cash / cashPerPoint) + regions * pointsPerRegion;
}

export function scoreOf(state: GameState, player: PlayerId): number {
  return points(
    state,
    state.players.find((p) => p.id === player)!,
    connectedRegions(state, player).length,
  );
}

/** In turn order; more than one only on a full tie. */
export function winnersOf(state: GameState): PlayerId[] {
  let winners: PlayerId[] = [];
  let best: number[] = [];
  for (const player of state.players) {
    const regions = connectedRegions(state, player.id).length;
    const rank = [points(state, player, regions), regions, player.delivered];
    // The first difference decides.
    const lead = rank.map((n, i) => n - (best[i] ?? -1)).find((d) => d !== 0);
    if (lead === undefined) winners.push(player.id);
    else if (lead > 0) [winners, best] = [[player.id], rank];
  }
  return winners;
}
