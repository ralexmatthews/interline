import { boardFor } from "../data/railMap.ts";
import { DEFAULT_RULES, type Rules } from "./rules.ts";
import { drawTicket } from "./tickets.ts";
import type { GameState, Player, Ticket } from "./types.ts";

export type PlayerSetup = { name: string; bot: string | null };

export function createGame(options: {
  seed: number;
  players: PlayerSetup[];
  rules?: Partial<Rules>;
}): GameState {
  const { seed } = options;
  const merged = { ...DEFAULT_RULES, ...options.rules };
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
    offers[region] = Array.from({ length: rules.ticketsPerRegion }, () => {
      const [ticket, next] = drawTicket(
        rules,
        board,
        region,
        nextTicketId++,
        rng,
      );
      rng = next;
      return ticket;
    });
  }

  return {
    version: 1,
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
    spikeBy: null,
    finalRound: null,
  };
}
