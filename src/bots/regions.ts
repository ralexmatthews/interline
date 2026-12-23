import type { Cargo, RegionId } from "../data/railMap.ts";
import {
  boardOf,
  connectedRegions,
  networkOf,
  type GameState,
  type PlayerId,
} from "../engine/index.ts";
import { turnsLeft } from "./routes.ts";

/** Pay a connected region is expected to add each turn. */
const REWARD_PER_TURN = 300;

function homeRegion(state: GameState, player: PlayerId): RegionId {
  const { home } = state.players.find((p) => p.id === player)!;
  return boardOf(state).cities.get(home!)!.region;
}

/** Regions the network reaches, most cities first, ties in board order. */
function networkRegions(state: GameState, player: PlayerId): RegionId[] {
  const { cities, regions } = boardOf(state);
  const counts = new Map<RegionId, number>();
  for (const city of networkOf(state, player)) {
    const { region } = cities.get(city)!;
    counts.set(region, (counts.get(region) ?? 0) + 1);
  }
  return regions
    .filter((region) => counts.has(region))
    .toSorted((a, b) => counts.get(b)! - counts.get(a)!);
}

/** The home region, and the other region holding most of the player's network. */
export function homeRegions(state: GameState, player: PlayerId): RegionId[] {
  const home = homeRegion(state, player);
  const other = networkRegions(state, player).find((r) => r !== home);
  return other === undefined ? [home] : [home, other];
}

/** The specialty of the home region, else of the region with most of the network. */
export function ownCargo(state: GameState, player: PlayerId): Cargo | null {
  const { specialties } = boardOf(state);
  return (
    specialties.get(homeRegion(state, player)) ??
    specialties.get(networkRegions(state, player)[0]!) ??
    null
  );
}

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
