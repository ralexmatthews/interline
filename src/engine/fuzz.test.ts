import { describe, expect, it } from "vitest";
import { boardFor, distance } from "../data/railMap.ts";
import { applyAction } from "./apply.ts";
import { checkAction } from "./check.ts";
import { legalActions } from "./legal.ts";
import { nextInt, type RngState } from "./rng.ts";
import type { Rules } from "./rules.ts";
import { expectSound, inTurn, must, newGame } from "./testUtils.ts";
import type { Action, GameState } from "./types.ts";

const PLAYER_COUNTS = [2, 3, 4, 5, 6];
const GAMES = 5;
/** Random players rarely drive the spike, so their games stop here. */
const LAST_ROUND = 20;
const MAX_ACTIONS = 5000;

type Game = { actions: Action[]; final: GameState; endTurns: number[] };

/** An action type at random, then one of that type's legal actions. */
function pick(actions: Action[], rng: RngState): [Action, RngState] {
  const types = [...new Set(actions.map((a) => a.type))];
  const [t, afterType] = nextInt(rng, types.length);
  const ofType = actions.filter((a) => a.type === types[t]);
  const [i, next] = nextInt(afterType, ofType.length);
  return [ofType[i]!, next];
}

function expectAllLegalApply(state: GameState, actions: Action[]): void {
  const before = JSON.stringify(state);
  for (const action of actions)
    expect(applyAction(state, action).error).toBeUndefined();
  expect(JSON.stringify(state)).toBe(before);
}

function expectCargoPlay(actions: Action[]): void {
  const types = new Set(actions.map((a) => a.type));
  for (const type of ["load", "deliver", "dump"] as const)
    expect(types).toContain(type);
}

/** So that random play cannot quietly stop reaching them. */
function expectDeliveriesAndTolls(finals: GameState[]): void {
  const players = finals.flatMap((final) => final.players);
  expect(players.some((p) => p.delivered > 0)).toBe(true);
  expect(players.some((p) => p.ledger.tollsPaid > 0)).toBe(true);
}

/** The turns each player should have ended. */
function evenTurns({ players, phase, finalRound }: GameState): number[] {
  const rounds = phase.kind === "gameOver" ? finalRound! : LAST_ROUND;
  return players.map(() => rounds);
}

function playRandomGame(
  players: number,
  seed: number,
  options: {
    rules?: Partial<Rules>;
    after?: (state: GameState) => GameState;
  } = {},
): Game {
  const { rules, after = (s: GameState) => s } = options;
  let state = newGame(players, seed, rules);
  let rng: RngState = seed;
  const actions: Action[] = [];
  const endTurns = state.players.map(() => 0);
  try {
    expectSound(state);
    while (state.phase.kind !== "gameOver" && state.round <= LAST_ROUND) {
      expect(actions.length).toBeLessThan(MAX_ACTIONS);
      const legal = legalActions(state);
      expect(legal.length).toBeGreaterThan(0);
      if (actions.length % 25 === 0) expectAllLegalApply(state, legal);
      let action: Action;
      [action, rng] = pick(legal, rng);
      if (action.type === "endTurn") endTurns[state.current]!++;
      actions.push(action);
      state = after(must(state, action));
      expectSound(state);
    }
  } catch (cause) {
    throw new Error(
      `${players} players, seed ${seed}, action ${actions.length} ` +
        `(${JSON.stringify(actions.at(-1))}): ${String(cause)}`,
      { cause },
    );
  }
  return { actions, final: state, endTurns };
}

const seedFor = (players: number, game: number) => players * 1000 + game;

describe("random games", () => {
  it.each(PLAYER_COUNTS)(
    "stay sound with %i players",
    (players) => {
      const finals: GameState[] = [];
      for (let game = 0; game < GAMES; game++) {
        const { final, endTurns } = playRandomGame(
          players,
          seedFor(players, game),
        );
        expect(endTurns).toStrictEqual(evenTurns(final));
        finals.push(final);
      }
      expectDeliveriesAndTolls(finals);
    },
    30_000,
  );
});

// Random players rarely afford upgrades or the spike on real money.
describe("random games with money to burn", () => {
  it("reach every upgrade and the spike, and stay sound", () => {
    const bought = new Set<string>();
    const played: Action[] = [];
    let spikes = 0;
    const finals: GameState[] = [];
    for (const players of PLAYER_COUNTS) {
      for (let game = 0; game < GAMES; game++) {
        const { actions, final, endTurns } = playRandomGame(
          players,
          seedFor(players, game),
          { rules: { startingCash: 30_000 } },
        );
        for (const action of actions)
          if (action.type === "upgrade") bought.add(action.upgrade);
        played.push(...actions);
        if (final.spikeBy !== null) spikes++;
        finals.push(final);
        expect(endTurns).toStrictEqual(evenTurns(final));
      }
    }
    expect([...bought].sort()).toStrictEqual([
      "crew",
      "slot",
      "speed",
      "train",
    ]);
    expect(spikes).toBeGreaterThan(0);
    expectDeliveriesAndTolls(finals);
    expectCargoPlay(played);
  }, 30_000);
});

describe("replay and save", () => {
  it.each(PLAYER_COUNTS)(
    "a recorded %i-player game replays to the same state",
    (players) => {
      const seed = seedFor(players, 0);
      const { actions, final } = playRandomGame(players, seed);

      const replayed = actions.reduce(must, newGame(players, seed));
      expect(replayed).toStrictEqual(final);

      const saved = playRandomGame(players, seed, {
        after: (state) => JSON.parse(JSON.stringify(state)),
      });
      expect(saved.actions).toStrictEqual(actions);
      expect(saved.final).toStrictEqual(final);
    },
    30_000,
  );
});

const BAD_CITIES = ["Atlantis", "constructor", "__proto__"];
const BAD_TRACKS = [9999, -1, NaN, "0", "constructor"];
const BAD_TRAINS = [99, -1, 0.5, NaN, "0", "__proto__"];
const BAD_TICKETS = [999999, -1, NaN, "0"];
const BAD_UPGRADES = ["wings", "constructor", "__proto__", ["speed"]];
const BAD_CARGOS = ["gold", "constructor", "__proto__", ["coal"], undefined];
const BAD_TYPES = ["fly", "constructor", "__proto__", ["endTurn"], undefined];

/** Actions that are wrong in one way, each sent by `player`. */
function malformed(player: string): unknown[] {
  const bases: Record<string, unknown>[] = [
    { type: "chooseHome", player, city: "Chicago" },
    { type: "placeStarter", player, track: 0 },
    { type: "move", player, train: 0, track: 0 },
    { type: "claim", player, train: 0, ticket: 0 },
    { type: "load", player, train: 0 },
    { type: "deliver", player, train: 0 },
    { type: "dump", player, train: 0, cargo: "coal" },
    { type: "build", player, track: 0 },
    { type: "upgrade", player, train: 0, upgrade: "speed" },
    { type: "endTurn", player },
  ];
  const bad: Record<string, unknown[]> = {
    player: ["p9", "constructor", undefined],
    city: [...BAD_CITIES, undefined],
    track: [...BAD_TRACKS, undefined],
    train: [...BAD_TRAINS, undefined],
    ticket: [...BAD_TICKETS, undefined],
    upgrade: [...BAD_UPGRADES, undefined],
    cargo: BAD_CARGOS,
    type: BAD_TYPES,
  };
  const broken = bases.flatMap((base) =>
    Object.keys(base).flatMap((field) =>
      bad[field]!.map((value) => ({ ...base, [field]: value })),
    ),
  );
  return [...broken, null, undefined, 7, "endTurn", [], {}];
}

const show = (action: unknown) => JSON.stringify(action) ?? "undefined";

/** True for a typed error from both, no throw and no change to the state. */
function isRefused(state: GameState, action: unknown): boolean {
  const before = JSON.stringify(state);
  try {
    const checked = checkAction(state, action as Action);
    const result = applyAction(state, action as Action);
    return (
      typeof checked?.code === "string" &&
      result.error?.code === checked.code &&
      result.state === undefined &&
      JSON.stringify(state) === before
    );
  } catch {
    return false;
  }
}

function phases(): [string, GameState][] {
  const chooseHome = newGame();
  const starter = must(
    must(chooseHome, { type: "chooseHome", player: "p0", city: "Chicago" }),
    { type: "chooseHome", player: "p1", city: "Dallas" },
  );
  // A capital and cash, so upgrade checks reach the upgrade name.
  const turn = inTurn(["Kansas City", "Dallas"], { cash: [9000, 9000] });
  const gameOver: GameState = {
    ...turn,
    phase: { kind: "gameOver", winners: ["p0"] },
  };
  return [
    ["chooseHome", chooseHome],
    ["starterTrack", starter],
    ["turn", turn],
    ["gameOver", gameOver],
  ];
}

describe("malformed actions", () => {
  it.each(phases())("are all refused during %s", (_phase, state) => {
    const actions = malformed(state.players[state.current]!.id);
    const accepted = actions.filter((action) => !isRefused(state, action));
    expect(accepted.map(show)).toStrictEqual([]);
  });

  it("name the bad target when the phase and player are right", () => {
    const [chooseHome, starter, turn] = phases().map(([, state]) => state);
    const cases: [GameState, Record<string, unknown>][] = [
      ...BAD_CITIES.map((city): [GameState, Record<string, unknown>] => [
        chooseHome!,
        { type: "chooseHome", city },
      ]),
      ...BAD_TRACKS.flatMap((track): [GameState, Record<string, unknown>][] => [
        [starter!, { type: "placeStarter", track }],
        [turn!, { type: "build", track }],
        [turn!, { type: "move", train: 0, track }],
      ]),
      ...BAD_TRAINS.flatMap((train): [GameState, Record<string, unknown>][] => [
        [turn!, { type: "move", train, track: 0 }],
        [turn!, { type: "claim", train, ticket: 0 }],
        [turn!, { type: "upgrade", train, upgrade: "speed" }],
        [turn!, { type: "load", train }],
        [turn!, { type: "deliver", train }],
        [turn!, { type: "dump", train, cargo: "coal" }],
      ]),
      ...BAD_CARGOS.map((cargo): [GameState, Record<string, unknown>] => [
        turn!,
        { type: "dump", train: 0, cargo },
      ]),
      ...BAD_TICKETS.map((ticket): [GameState, Record<string, unknown>] => [
        turn!,
        { type: "claim", train: 0, ticket },
      ]),
      ...BAD_UPGRADES.map((upgrade): [GameState, Record<string, unknown>] => [
        turn!,
        { type: "upgrade", train: 0, upgrade },
      ]),
    ];
    const wrong = cases.flatMap(([state, fields]) => {
      const action = { player: state.players[state.current]!.id, ...fields };
      const code = checkAction(state, action as Action)?.code;
      return code === "invalid-target" ? [] : [`${show(action)}: ${code}`];
    });
    expect(wrong).toStrictEqual([]);
  });

  it.each(BAD_CITIES)("distance throws RangeError for %s", (city) => {
    const board = boardFor(2);
    expect(() => distance(board, city, "Chicago")).toThrow(RangeError);
    expect(() => distance(board, "Chicago", city)).toThrow(RangeError);
    expect(() => distance(board, city, city)).toThrow(RangeError);
  });
});
