import {
  distance,
  type Board,
  type CityId,
  type RegionId,
} from "../data/railMap.ts";
import { nextFloat, nextInt, type RngState } from "./rng.ts";
import type { Rules } from "./rules.ts";
import type { GameState, Ticket, TicketId } from "./types.ts";

export function makeTicket(
  rules: Rules,
  board: Board,
  id: TicketId,
  from: CityId,
  to: CityId,
): Ticket {
  const spaces = distance(board, from, to);
  const perSpace =
    spaces < rules.longTicketFrom
      ? rules.shortPayoutPerSpace
      : rules.longPayoutPerSpace;
  return { id, from, to, spaces, payout: spaces * perSpace };
}

function drawCity(
  rules: Rules,
  board: Board,
  region: RegionId,
  rng: RngState,
): [CityId, RngState] {
  const cities = board.citiesByRegion.get(region)!;
  const [value, next] = nextFloat(rng);
  // The capital is first.
  const roll = value * (rules.capitalWeight + cities.length - 1);
  const index =
    roll < rules.capitalWeight ? 0 : 1 + Math.floor(roll - rules.capitalWeight);
  return [cities[index]!, next];
}

export function drawTicket(
  rules: Rules,
  board: Board,
  region: RegionId,
  id: TicketId,
  rng: RngState,
): [Ticket, RngState] {
  const [from, afterFrom] = drawCity(rules, board, region, rng);
  const [localRoll, afterRoll] = nextFloat(afterFrom);

  let to: CityId;
  let next: RngState;
  if (localRoll < rules.localShare) {
    const others = board.citiesByRegion.get(region)!.filter((c) => c !== from);
    const [index, afterTo] = nextInt(afterRoll, others.length);
    to = others[index]!;
    next = afterTo;
  } else {
    const away = board.regions.filter((r) => r !== region);
    const [index, afterRegion] = nextInt(afterRoll, away.length);
    [to, next] = drawCity(rules, board, away[index]!, afterRegion);
  }
  return [makeTicket(rules, board, id, from, to), next];
}

/** Where a face-up ticket sits. */
export function findOffer(
  state: GameState,
  id: TicketId,
): { region: RegionId; slot: number; ticket: Ticket } | undefined {
  for (const [region, offers] of Object.entries(state.offers)) {
    const slot = offers.findIndex((t) => t.id === id);
    if (slot >= 0) return { region, slot, ticket: offers[slot]! };
  }
  return undefined;
}
