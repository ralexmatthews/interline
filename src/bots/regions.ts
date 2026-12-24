import type { RegionId } from "../data/railMap.ts";
import {
  boardOf,
  connectedRegions,
  type GameState,
  type PlayerId,
} from "../engine/index.ts";
import { turnsLeft } from "./routes.ts";

/** Pay a connected region is expected to add each turn. */
const REWARD_PER_TURN = 300;

/** What connecting this region is worth in pay for the rest of the game. */
export function rewardWorth(
  state: GameState,
  player: PlayerId,
  region: RegionId,
): number {
  const { specialties } = boardOf(state);
  const connected = connectedRegions(state, player);
  const specialty = specialties.get(region)!;
  const has =
    connected.includes(region) ||
    (specialty !== null &&
      connected.some((other) => specialties.get(other) === specialty));
  return has ? 0 : (turnsLeft(state) - 1) * REWARD_PER_TURN;
}
