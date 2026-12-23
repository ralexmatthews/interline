import { expect } from "vitest";
import {
  boardFor,
  trackBetween,
  type Cargo,
  type CityId,
  type TrackId,
} from "../data/railMap.ts";
import { applyAction } from "./apply.ts";
import { boardOf } from "./network.ts";
import type { Rules } from "./rules.ts";
import { createGame, newTrain } from "./setup.ts";
import { makeTicket } from "./tickets.ts";
import type { Action, GameState, Ticket } from "./types.ts";

/** Fixed prices, so that tuning the real ones breaks no test. */
const TEST_RULES: Partial<Rules> = {
  trackCostPerSpace: 200,
  landGrant: 300,
  speedCosts: [1000, 2000],
  slotCost: 750,
  secondTrainCost: 3500,
  crewCost: 1000,
  pointsPerRegion: 5,
  orderPay1: 400,
  orderPay2: 1000,
  orderPay3: 2000,
  orderShare2: 0.3,
  orderShare3: 0.1,
  specialtyPay: 2,
  cityLoads: 1,
  capitalLoads: 2,
  connectedLoads: 2,
};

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
    rules: { ...TEST_RULES, ...rules },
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
    taken: {},
  };
  return state;
}

/** Replaces the city's first offer, if it has one. */
export function withOffer(
  state: GameState,
  from: CityId,
  to: CityId,
): { state: GameState; ticket: Ticket } {
  const next = structuredClone(state);
  const board = boardOf(next);
  const ticket = makeTicket(next.rules, board, next.nextTicketId++, from, to);
  const offers = next.offers[board.cities.get(from)!.region]!;
  const slot = offers.findIndex((t) => t.from === from);
  offers[slot < 0 ? offers.length : slot] = ticket;
  return { state: next, ticket };
}

export function withOrder(
  state: GameState,
  city: CityId,
  cargo: Cargo,
  loads: number,
): GameState {
  const next = structuredClone(state);
  next.orders[city] = { cargo, loads };
  return next;
}

export function withCargo(
  state: GameState,
  player: number,
  train: number,
  cargo: Cargo[],
): GameState {
  const next = structuredClone(state);
  next.players[player]!.trains[train]!.cargo = [...cargo];
  return next;
}

/** Rules that must hold after any action. */
export function expectSound(state: GameState): void {
  const { rules, players } = state;
  const board = boardOf(state);
  let paid = 0;
  let received = 0;
  for (const player of players) {
    const { id, cash, ledger, trains } = player;
    let spaces = 0;
    for (const [track, owner] of Object.entries(state.owners))
      if (owner === id) spaces += board.tracks.get(Number(track))?.spaces ?? 0;
    let upgrades =
      (player.hasCrew ? rules.crewCost : 0) +
      Math.max(0, trains.length - 1) * rules.secondTrainCost;
    for (const { speed, slots } of trains) {
      const steps = rules.speeds.indexOf(speed);
      for (const cost of rules.speedCosts.slice(0, steps)) upgrades += cost;
      upgrades += (slots - rules.startingSlots) * rules.slotCost;
    }
    expect({ id, upgrades: ledger.upgrades }).toStrictEqual({ id, upgrades });
    if (state.round === 0) expect(ledger.track).toBe(0);
    // Starter tracks are free, so a player may own more than they paid for.
    const unpaid = spaces * rules.trackCostPerSpace - ledger.track;
    const longest = Math.max(
      ...[...board.tracks.values()].map((t) => t.spaces),
    );
    expect(unpaid).toBeGreaterThanOrEqual(0);
    expect(unpaid).toBeLessThanOrEqual(
      rules.starterTracks * longest * rules.trackCostPerSpace,
    );
    const audit =
      rules.startingCash +
      ledger.tickets +
      ledger.deliveries +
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
      expect(train.tickets.length + train.cargo.length).toBeLessThanOrEqual(
        train.slots,
      );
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

  expect(Object.keys(state.orders)).toStrictEqual([...board.cities.keys()]);
  for (const { id: city, makes } of board.cities.values()) {
    const { cargo, loads } = state.orders[city]!;
    expect(cargo, `order in ${city}`).not.toBe(makes);
    expect([1, 2, 3], `order in ${city}`).toContain(loads);
  }
  const mostTaken = Math.max(
    rules.cityLoads,
    rules.capitalLoads,
    rules.connectedLoads,
  );
  if (state.phase.kind === "turn")
    for (const taken of Object.values(state.phase.taken))
      expect(taken).toBeLessThanOrEqual(mostTaken);

  expect(Object.keys(state.offers)).toStrictEqual(board.regions);
  for (const region of board.regions)
    expect(state.offers[region]!.map((t) => t.from)).toStrictEqual(
      board.citiesByRegion
        .get(region)!
        .flatMap((city) => Array(rules.ticketsPerCity).fill(city)),
    );
}

/** So that any write to `value` throws. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}
