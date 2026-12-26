import { describe, expect, it } from "vitest";
import { distance } from "../data/highwayMap.ts";
import {
  applyAction,
  checkAction,
  legalActions,
  nextInt,
  type Action,
  type GameState,
  type RngState,
  type Rules,
} from "./index.ts";
import {
  deepFreeze,
  expectSound,
  inTurn,
  must,
  newGame,
  soldOut,
} from "./testUtils.ts";

const PLAYER_COUNTS = [2, 3, 4, 5, 6];
const LAST_DAY = 20;

/**
 * Mostly driving, toward the job on board if there is one. Otherwise an action
 * type at random, then one of that type's legal actions.
 */
function pick(state: GameState, rng: RngState): [Action, RngState] {
  const actions = legalActions(state);
  const [roll, afterRoll] = nextInt(rng, 4);
  const goal = state.players[state.current]!.job?.to;
  const drives = actions.flatMap((action) =>
    action.type === "drive"
      ? [{ action, away: goal ? distance(action.to, goal) : 0 }]
      : [],
  );
  const least = Math.min(...drives.map(({ away }) => away));
  const [t, afterType] = nextInt(
    afterRoll,
    new Set(actions.map((action) => action.type)).size,
  );
  const type = [...new Set(actions.map((action) => action.type))][t];
  const from =
    roll > 0 && drives.length > 0
      ? drives.filter(({ away }) => away === least).map((d) => d.action)
      : actions.filter((action) => action.type === type);
  const [i, next] = nextInt(afterType, from.length);
  return [from[i]!, next];
}

/** On a frozen state, so any write to it throws. */
function expectAllApply(state: GameState, legal: Action[]): void {
  const frozen = deepFreeze(structuredClone(state));
  const refused = legal.filter((action) => applyAction(frozen, action).error);
  expect(refused).toEqual([]);
}

function playRandomGame(
  players: number,
  seed: number,
  rules?: Partial<Rules>,
  after = (state: GameState) => state,
) {
  let state = newGame(players, seed, rules);
  let rng: RngState = seed;
  const actions: Action[] = [];
  const turns = state.players.map(() => 0);
  while (state.phase.kind !== "gameOver" && state.day <= LAST_DAY) {
    const legal = legalActions(state);
    expect(legal.length).toBeGreaterThan(0);
    if (actions.length % 50 === 0) expectAllApply(state, legal);
    let action: Action;
    [action, rng] = pick(state, rng);
    if (action.type === "endDay") turns[state.current]!++;
    actions.push(action);
    state = after(must(state, action));
    expectSound(state);
  }
  return { actions, final: state, turns };
}

describe("random games", () => {
  it.each(PLAYER_COUNTS)("stay sound with %i players", (players) => {
    const { turns } = playRandomGame(players, players * 100);
    expect(turns).toEqual(turns.map(() => LAST_DAY));
  });

  it("reach every kind of action when money and jobs are easy", () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3, 4]) {
      const { actions, final } = playRandomGame(3, seed, {
        startingCash: 2_000_000,
        dayCabRange: 60,
      });
      for (const { type } of actions) seen.add(type);
      expect(final.players.some((p) => p.delivered > 0)).toBe(true);
    }
    for (const type of ["pickUp", "buyHighway", "buyUpgrade"])
      expect(seen).toContain(type);
  });

  it("replay to the same state, through saving too", () => {
    const { actions, final } = playRandomGame(3, 7);
    expect(actions.reduce(must, newGame(3, 7))).toStrictEqual(final);
    const saved = playRandomGame(3, 7, undefined, (state) =>
      JSON.parse(JSON.stringify(state)),
    );
    expect(saved.final).toStrictEqual(final);
  });
});

const BAD_NAMES = ["Atlantis", "constructor", "__proto__", 7, null, undefined];
const phases: [string, GameState][] = [
  ["chooseStart", newGame()],
  ["turn", inTurn(["Denver", "Miami"], { phase: { buys: 1 } })],
  ["sold out", inTurn(["Denver", "Miami"], { game: { owners: soldOut() } })],
  [
    "gameOver",
    inTurn(["Denver", "Miami"], {
      game: { phase: { kind: "gameOver", winners: ["p0"] } },
    }),
  ],
];

describe("malformed actions", () => {
  const bases: Record<string, unknown>[] = [
    { type: "chooseStart", player: "p0", city: "Denver" },
    { type: "drive", player: "p0", to: "Cheyenne" },
    { type: "buyHighway", player: "p0", highway: "US-83" },
    { type: "buyUpgrade", player: "p0", upgrade: "radar" },
    { type: "endDay", player: "p0", highway: "I-70" },
  ];
  const broken = bases.flatMap((base) =>
    Object.keys(base).flatMap((field) =>
      BAD_NAMES.map((value) => ({ ...base, [field]: value })),
    ),
  );

  it.each(phases)("are refused without a throw during %s", (_name, state) => {
    const frozen = deepFreeze(structuredClone(state));
    for (const action of [...broken, null, undefined, 7, "endDay", []]) {
      const checked = checkAction(frozen, action as Action);
      const result = applyAction(frozen, action as Action);
      expect([action, typeof checked?.code]).toEqual([action, "string"]);
      expect(result.error).toEqual(checked);
    }
  });
});
