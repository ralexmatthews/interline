import { CARGOS, type Cargo, type CityId } from "../data/railMap.ts";
import { boardOf, connectedRegions } from "./network.ts";
import { nextFloat, nextInt, type RngState } from "./rng.ts";
import type { Rules } from "./rules.ts";
import type { GameState, Order, PlayerId, Train } from "./types.ts";

/** Never for what the city makes, nor the cargo it just received. */
export function drawOrder(
  rules: Rules,
  makes: Cargo,
  last: Cargo | null,
  since: number,
  rng: RngState,
): [Order, RngState] {
  const wanted = CARGOS.filter((cargo) => cargo !== makes && cargo !== last);
  const [pick, afterPick] = nextInt(rng, wanted.length);
  const [roll, next] = nextFloat(afterPick);
  const { orderShare2, orderShare3 } = rules;
  let loads = 1;
  if (roll < orderShare3) loads = 3;
  else if (roll < orderShare3 + orderShare2) loads = 2;
  return [{ cargo: wanted[pick]!, loads, since }, next];
}

export function basePay(rules: Rules, loads: number): number {
  return [rules.orderPay1, rules.orderPay2, rules.orderPay3][loads - 1]!;
}

/**
 * With double pay if the player has connected a region with that specialty, and
 * the extra for how long the order has waited, which is never doubled.
 */
export function payFor(
  state: GameState,
  player: PlayerId,
  order: Order,
): number {
  const { specialties } = boardOf(state);
  const double = connectedRegions(state, player).some(
    (region) => specialties.get(region) === order.cargo,
  );
  const { rules, round } = state;
  const pay = basePay(rules, order.loads) * (double ? rules.specialtyPay : 1);
  return pay + rules.orderGrowth * Math.max(0, round - order.since);
}

/** Loads the current player can still take from a city this turn. */
export function loadsLeft(state: GameState, city: CityId): number {
  const { phase, rules } = state;
  if (phase.kind !== "turn") return 0;
  const { cities, specialties } = boardOf(state);
  const { isCapital, region } = cities.get(city)!;
  const { id } = state.players[state.current]!;
  let limit = rules.cityLoads;
  if (isCapital) limit = rules.capitalLoads;
  else if (
    specialties.get(region) === null &&
    connectedRegions(state, id).includes(region)
  )
    limit = rules.connectedLoads;
  return Math.max(0, limit - (phase.taken[city] ?? 0));
}

export function canFill(train: Train, order: Order): boolean {
  const held = train.cargo.filter((cargo) => cargo === order.cargo);
  return held.length >= order.loads;
}
