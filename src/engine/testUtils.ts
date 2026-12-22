import { expect } from "vitest";
import {
  boardFor,
  trackBetween,
  type CityId,
  type TrackId,
} from "../data/railMap.ts";
import { applyAction } from "./apply.ts";
import { boardOf } from "./network.ts";
import type { Rules } from "./rules.ts";
import { createGame, newTrain } from "./setup.ts";
import { makeTicket } from "./tickets.ts";
import type { Action, GameState, Ticket } from "./types.ts";

export function newGame(
  players = 2,
  seed = 1,
  rules?: Partial<Rules>,
): GameState {
  return createGame({
    seed,
    players: Array.from({ length: players }, (_, i) => ({
      name: `P${i}`,
      bot: null,
    })),
    rules,
  });
}

export function must(state: GameState, action: Action): GameState {
  const result = applyAction(state, action);
  if (result.error)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.state;
}

export function trackId(a: CityId, b: CityId): TrackId {
  const track = trackBetween(boardFor(6), a, b);
  if (!track) throw new Error(`No track from ${a} to ${b}`);
  return track.id;
}

/** Skips setup: player 0's turn. `own[i]` is player i's track. */
export function inTurn(
  homes: CityId[],
  options: {
    own?: [CityId, CityId][][];
    cash?: number[];
    round?: number;
    rules?: Partial<Rules>;
  } = {},
): GameState {
  const state = newGame(homes.length, 1, options.rules);
  state.players.forEach((player, i) => {
    player.home = homes[i]!;
    player.trains = [newTrain(state.rules, homes[i]!)];
    player.cash = options.cash?.[i] ?? player.cash;
    for (const [a, b] of options.own?.[i] ?? [])
      state.owners[trackId(a, b)] = player.id;
  });
  state.round = options.round ?? 1;
  state.phase = {
    kind: "turn",
    buildsLeft: state.rules.buildsPerTurn,
    upgraded: false,
  };
  return state;
}

/** Replaces the region's first offer. */
export function withOffer(
  state: GameState,
  from: CityId,
  to: CityId,
): { state: GameState; ticket: Ticket } {
  const next = structuredClone(state);
  const board = boardOf(next);
  const ticket = makeTicket(next.rules, board, next.nextTicketId++, from, to);
  next.offers[board.cities.get(from)!.region]![0] = ticket;
  return { state: next, ticket };
}

/** Rules that must hold after any action. */
export function expectSound(state: GameState): void {
  const { rules, players } = state;
  const board = boardOf(state);
  let paid = 0;
  let received = 0;
  for (const { id, cash, ledger, trains } of players) {
    const audit =
      rules.startingCash +
      ledger.tickets +
      ledger.grants +
      ledger.tollsReceived -
      ledger.tollsPaid -
      ledger.track -
      ledger.upgrades;
    expect({ id, cash }).toStrictEqual({ id, cash: audit });
    expect(cash).toBeGreaterThanOrEqual(0);
    paid += ledger.tollsPaid;
    received += ledger.tollsReceived;
    expect(trains.length).toBeLessThanOrEqual(rules.maxTrains);
    for (const train of trains) {
      expect(train.tickets.length).toBeLessThanOrEqual(train.slots);
      expect(train.slots).toBeLessThanOrEqual(rules.maxSlots);
      expect(train.movesLeft).toBeGreaterThanOrEqual(0);
    }
  }
  expect(paid).toBe(received);

  const ids = players.map((p) => p.id);
  for (const [track, owner] of Object.entries(state.owners)) {
    expect(ids, `owner of track ${track}`).toContain(owner);
    expect(board.tracks.has(Number(track)), `track ${track} in play`).toBe(
      true,
    );
  }

  expect(Object.keys(state.offers)).toStrictEqual(board.regions);
  for (const region of board.regions)
    expect(state.offers[region]).toHaveLength(rules.ticketsPerRegion);
}
