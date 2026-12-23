import { boardFor, type CityId } from "../data/railMap.ts";
import { drawOrder } from "./orders.ts";
import { checkSeed } from "./rng.ts";
import { DEFAULT_RULES, type Rules } from "./rules.ts";
import { drawTicket } from "./tickets.ts";
import type { GameState, Order, Player, Ticket, Train } from "./types.ts";

export type PlayerSetup = { name: string; bot: string | null };

/** A basic train standing in `city`. */
export function newTrain(rules: Rules, city: CityId): Train {
  const speed = rules.speeds[0]!;
  return {
    position: { at: "city", city },
    speed,
    slots: rules.startingSlots,
    tickets: [],
    cargo: [],
    movesLeft: speed,
  };
}

/** Snake order: forward, back, forward. */
export function starterPlayer(pick: number, players: number): number {
  const seat = pick % players;
  return Math.floor(pick / players) % 2 === 0 ? seat : players - 1 - seat;
}

export function createGame(options: {
  seed: number;
  players: PlayerSetup[];
  rules?: Partial<Rules>;
}): GameState {
  const { seed } = options;
  checkSeed(seed);
  const overrides = Object.entries(options.rules ?? {}).filter(
    ([, value]) => value !== undefined,
  );
  const merged: Rules = {
    ...DEFAULT_RULES,
    ...(Object.fromEntries(overrides) as Partial<Rules>),
  };
  const rules: Rules = {
    ...merged,
    speeds: [...merged.speeds],
    speedCosts: [...merged.speedCosts],
  };
  const board = boardFor(options.players.length);

  const players: Player[] = options.players.map(({ name, bot }, i) => ({
    id: `p${i}`,
    name,
    bot,
    home: null,
    cash: rules.startingCash,
    trains: [],
    hasCrew: false,
    delivered: 0,
    ledger: {
      tickets: 0,
      deliveries: 0,
      grants: 0,
      tollsReceived: 0,
      tollsPaid: 0,
      track: 0,
      upgrades: 0,
    },
  }));

  let rng = seed >>> 0;
  let nextTicketId = 0;
  const offers: Record<string, Ticket[]> = {};
  for (const region of board.regions) {
    offers[region] = board.citiesByRegion.get(region)!.flatMap((city) =>
      Array.from({ length: rules.ticketsPerCity }, () => {
        const [ticket, next] = drawTicket(
          rules,
          board,
          city,
          nextTicketId++,
          rng,
        );
        rng = next;
        return ticket;
      }),
    );
  }

  const orders: Record<string, Order> = {};
  for (const city of board.cities.values()) {
    const [order, next] = drawOrder(rules, city.makes, null, rng);
    orders[city.id] = order;
    rng = next;
  }

  return {
    version: 3,
    seed,
    rng,
    rules,
    players,
    current: 0,
    round: 0,
    phase: { kind: "chooseHome" },
    owners: {},
    offers,
    nextTicketId,
    orders,
    spikeBy: null,
    finalRound: null,
  };
}
