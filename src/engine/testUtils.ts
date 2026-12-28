import { expect } from "vitest";
import { CITIES, HIGHWAYS, isCity, spotAt } from "../data/highwayMap.ts";
import { applyAction } from "./apply.ts";
import { highwayPrice, rangeWith, upgradePrice, type Rules } from "./rules.ts";
import { createGame, dealJobs } from "./setup.ts";
import type { Action, GameEvent, GameState, Player } from "./types.ts";

/** Fixed prices, so that tuning the real ones breaks no test. */
export const TEST_RULES: Partial<Rules> = {
  startingCash: 50_000,
  dayCabRange: 8,
  sleeperCost: 60_000,
  sleeperRange: 4,
  radarCost: 40_000,
  radarRange: 3,
  nightPrice: 3000,
  highwayBase: 8000,
  highwayPerMeet: 1000,
  jobsBeforeBuying: 0,
  cannonballPrize: 75_000,
  scorePerHighway: 20_000,
};

export const newGame = (
  players = 2,
  seed = 1,
  rules?: Partial<Rules>,
  first = 0,
): GameState =>
  createGame({
    seed,
    first,
    players: Array.from({ length: players }, (_, i) => ({
      name: `P${i}`,
      bot: null,
    })),
    rules: { ...TEST_RULES, ...rules },
  });

/** Skips setup: player 0's turn on day 1, with trucks at these places. */
export function inTurn(
  at: string[],
  change: {
    rules?: Partial<Rules>;
    phase?: { left?: number; bought?: boolean };
    game?: Partial<GameState>;
    players?: Partial<Player>[];
  } = {},
): GameState {
  const state = newGame(at.length, 1, change.rules);
  dealJobs(state);
  return {
    ...state,
    day: 1,
    phase: {
      kind: "turn",
      left: state.rules.dayCabRange,
      bought: false,
      ...change.phase,
    },
    ...change.game,
    players: state.players.map((player, i) => ({
      ...player,
      at: at[i]!,
      ...change.players?.[i],
    })),
  };
}

/** Every highway sold, the ones in `mine` to p0 and the rest to p1. */
export const soldOut = (mine: string[] = []): GameState["owners"] =>
  Object.fromEntries(
    [...HIGHWAYS.keys()].map((id) => [id, mine.includes(id) ? "p0" : "p1"]),
  );

export function step(
  state: GameState,
  action: Action,
): { state: GameState; events: GameEvent[] } {
  const result = applyAction(state, action);
  if (result.error)
    throw new Error(`${result.error.code}: ${result.error.message}`);
  return result;
}

export const must = (state: GameState, action: Action): GameState =>
  step(state, action).state;

export const refusal = (state: GameState, action: Action) =>
  applyAction(state, action).error?.code;

/** Drives the current player's truck through these spots. */
export const driveOn = (state: GameState, path: readonly string[]): GameState =>
  path.reduce(
    (now, to) =>
      must(now, { type: "drive", player: now.players[now.current]!.id, to }),
    state,
  );

/** Rules that must hold after any action. */
export function expectSound(state: GameState): void {
  const { rules, players, owners, jobs, phase } = state;
  let paid = 0;
  let received = 0;
  for (const player of players) {
    const { id, cash, ledger, upgrades, at, job, runTo } = player;
    const owned = Object.keys(owners).filter((h) => owners[h] === id);
    const spent = {
      highways: owned.reduce((sum, h) => sum + highwayPrice(rules, h), 0),
      upgrades: upgrades.reduce((sum, u) => sum + upgradePrice(rules, u), 0),
    };
    expect({ id, ...ledger }).toMatchObject({ id, ...spent });
    const audit =
      rules.startingCash +
      ledger.jobs +
      ledger.nightsReceived +
      ledger.prize -
      ledger.nightsPaid -
      ledger.highways -
      ledger.upgrades;
    expect({ id, cash }).toStrictEqual({ id, cash: audit });
    expect(cash).toBeGreaterThanOrEqual(0);
    expect(new Set(upgrades).size).toBe(upgrades.length);
    if (at !== null) expect(spotAt(at).id).toBe(at);
    if (job) expect(isCity(job.to) && job.to !== job.from).toBe(true);
    expect(job !== null && runTo !== null).toBe(false);
    paid += ledger.nightsPaid;
    received += ledger.nightsReceived;
  }
  // The rest went to the bank.
  expect(received).toBeLessThanOrEqual(paid);
  const ids = players.map((p) => p.id);
  for (const [highway, owner] of Object.entries(owners)) {
    expect(ids).toContain(owner);
    expect(HIGHWAYS.has(highway)).toBe(true);
  }
  expect(Object.keys(jobs)).toStrictEqual(
    phase.kind === "chooseStart" ? [] : [...CITIES],
  );
  for (const [city, { from, to, pay }] of Object.entries(jobs)) {
    expect(from).toBe(city);
    expect(to).not.toBe(city);
    expect(isCity(to)).toBe(true);
    expect(pay).toBeGreaterThan(0);
  }
  if (phase.kind === "turn") {
    expect(phase.left).toBeGreaterThanOrEqual(0);
    expect(phase.left).toBeLessThanOrEqual(
      rangeWith(rules, players[state.current]!.upgrades),
    );
    if (phase.bought) expect(phase.left).toBe(0);
  }
}

/** So that any write to `value` throws. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}
