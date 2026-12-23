import { describe, expect, it } from "vitest";
import { applyAction } from "./apply.ts";
import { legalActions } from "./legal.ts";
import { boardOf } from "./network.ts";
import { inTurn, must, newGame, trackId } from "./testUtils.ts";
import type { Action, ErrorCode, GameState } from "./types.ts";

type Pair = [string, string];

const current = (state: GameState) => state.players[state.current]!.id;

const move = (state: GameState, a: string, b: string, train = 0): Action => ({
  type: "move",
  player: current(state),
  train,
  track: trackId(a, b),
});

const load = (state: GameState, train = 0): Action => ({
  type: "load",
  player: current(state),
  train,
});

const endTurn = (state: GameState): GameState =>
  must(state, { type: "endTurn", player: current(state) });

const pass = (state: GameState): GameState => {
  let next = endTurn(state);
  while (next.current !== state.current) next = endTurn(next);
  return next;
};

function errorOf(state: GameState, action: Action): ErrorCode | undefined {
  const before = structuredClone(state);
  const { error } = applyAction(state, action);
  expect(state).toEqual(before);
  return error?.code;
}

const train = (state: GameState, player = 0, index = 0) =>
  state.players[player]!.trains[index]!;

const line: Pair[] = [
  ["Kansas City", "St. Louis"],
  ["St. Louis", "Memphis"],
  ["Memphis", "Jackson"],
];
const onLine = () => inTurn(["Kansas City", "Dallas"], { own: [line] });
const rival = (cash?: number) =>
  inTurn(["Kansas City", "Dallas"], {
    own: [[], [["Kansas City", "St. Louis"]]],
    cash: cash === undefined ? undefined : [cash],
  });

describe("moving", () => {
  it("spends moves and stops partway along a track", () => {
    let state = onLine();
    state = must(state, move(state, "Kansas City", "St. Louis"));
    state = must(state, move(state, "St. Louis", "Memphis"));
    expect(train(state).movesLeft).toBe(1);
    expect(train(state).position).toEqual({ at: "city", city: "Memphis" });
    state = must(state, move(state, "Memphis", "Jackson"));
    expect(train(state).movesLeft).toBe(0);
    expect(train(state).position).toEqual({
      at: "track",
      track: trackId("Memphis", "Jackson"),
      to: "Jackson",
      left: 1,
    });

    state = pass(state);
    state = must(state, move(state, "Memphis", "Jackson"));
    expect(train(state).position).toEqual({ at: "city", city: "Jackson" });
    expect(train(state).movesLeft).toBe(4);
  });

  it("keeps a train partway on its own track", () => {
    let state = onLine();
    for (const [a, b] of line) state = must(state, move(state, a, b));
    state = pass(state);
    expect(errorOf(state, move(state, "Kansas City", "St. Louis"))).toBe(
      "not-allowed",
    );
    expect(errorOf(state, move(state, "St. Louis", "Memphis"))).toBe(
      "not-allowed",
    );
    expect(errorOf(state, load(state))).toBe("not-allowed");
  });

  it("refuses bad moves", () => {
    const state = onLine();
    expect(errorOf(state, move(state, "Kansas City", "Omaha"))).toBe(
      "not-allowed",
    );
    expect(errorOf(state, move(state, "St. Louis", "Memphis"))).toBe(
      "invalid-target",
    );
    expect(
      errorOf(state, { type: "move", player: "p0", train: 0, track: 9999 }),
    ).toBe("invalid-target");
    train(state).movesLeft = 0;
    expect(errorOf(state, move(state, "Kansas City", "St. Louis"))).toBe(
      "not-allowed",
    );
  });

  it.each([-1, 1, 99, 0.5, NaN])("refuses train %s", (index) => {
    const state = onLine();
    expect(errorOf(state, move(state, "Kansas City", "St. Louis", index))).toBe(
      "invalid-target",
    );
    expect(errorOf(state, load(state, index))).toBe("invalid-target");
  });
});

describe("tolls", () => {
  it("pays the owner on entering a rival's track", () => {
    const state = rival();
    const next = must(state, move(state, "Kansas City", "St. Louis"));
    expect(next.players.map((p) => p.cash)).toEqual([1900, 2100]);
    expect(next.players[0]!.ledger.tollsPaid).toBe(100);
    expect(next.players[1]!.ledger.tollsReceived).toBe(100);
  });

  it("needs the whole toll", () => {
    const poor = rival(99);
    expect(errorOf(poor, move(poor, "Kansas City", "St. Louis"))).toBe(
      "cannot-afford",
    );
    const enough = rival(100);
    const next = must(enough, move(enough, "Kansas City", "St. Louis"));
    expect(next.players[0]!.cash).toBe(0);
  });

  it("is charged once for a track crossed over two turns", () => {
    let state = inTurn(["New Orleans", "Dallas", "Atlanta"], {
      own: [[], [["New Orleans", "Miami"]]],
    });
    state = must(state, move(state, "New Orleans", "Miami"));
    expect(train(state).position).toMatchObject({ at: "track", left: 2 });
    state = pass(state);
    state.players[0]!.cash = 0;
    state = must(state, move(state, "New Orleans", "Miami"));
    expect(train(state).position).toEqual({ at: "city", city: "Miami" });
    expect(state.players[0]!.ledger.tollsPaid).toBe(100);
    expect(state.players[1]!.cash).toBe(2100);
  });
});

describe("ending turns", () => {
  it.each([null, undefined, { type: ["endTurn"], player: "p0" }])(
    "refuses %j as an action",
    (action) => {
      expect(errorOf(onLine(), action as unknown as Action)).toBe(
        "not-allowed",
      );
    },
  );

  it("lets a broke player among rival tracks end the turn", () => {
    const state = inTurn(["St. Louis", "Dallas"], { cash: [0] });
    for (const id of boardOf(state).tracksAt.get("St. Louis")!)
      state.owners[id] = "p1";
    const actions = legalActions(state);
    expect(actions.map((a) => a.type)).not.toContain("move");
    expect(actions).toContainEqual({ type: "endTurn", player: "p0" });
    expect(endTurn(state).current).toBe(1);
  });

  it("passes the turn and counts rounds", () => {
    const start = onLine();
    start.players[1]!.hasCrew = true;
    train(start, 1).movesLeft = 0;
    const second = endTurn(start);
    expect(second.current).toBe(1);
    expect(second.round).toBe(1);
    expect(second.phase).toEqual({
      kind: "turn",
      buildsLeft: 2,
      upgraded: false,
      taken: {},
    });
    expect(train(second, 1).movesLeft).toBe(5);

    const third = endTurn(second);
    expect(third.current).toBe(0);
    expect(third.round).toBe(2);
  });

  it("refuses acting out of turn", () => {
    const state = onLine();
    expect(errorOf(state, { type: "endTurn", player: "p1" })).toBe(
      "not-your-turn",
    );
    expect(
      errorOf(state, {
        type: "move",
        player: "p1",
        train: 0,
        track: trackId("Kansas City", "St. Louis"),
      }),
    ).toBe("not-your-turn");
  });
});

describe("legalActions in a turn", () => {
  it.each([2, 6])("only offers actions that work (%i players)", (players) => {
    let state = newGame(players);
    while (state.phase.kind !== "turn")
      state = must(state, legalActions(state)[0]!);
    const seen = new Set<string>();
    for (let step = 0; step < 200 && state.phase.kind !== "gameOver"; step++) {
      const actions = legalActions(state);
      for (const action of actions) {
        expect(applyAction(state, action).error).toBeUndefined();
      }
      seen.add(actions[0]!.type);
      state = must(state, actions[0]!);
    }
    expect([...seen].sort()).toEqual([
      "build",
      "dump",
      "endTurn",
      "load",
      "move",
      "upgrade",
    ]);
  });
});
