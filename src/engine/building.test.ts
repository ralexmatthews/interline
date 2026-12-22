import { describe, expect, it } from "vitest";
import { applyAction } from "./apply.ts";
import { legalActions } from "./legal.ts";
import { ownerOf } from "./network.ts";
import { newTrain } from "./setup.ts";
import { inTurn, must, trackId } from "./testUtils.ts";
import type { Action, ErrorCode, GameState, Upgrade } from "./types.ts";

type Pair = [string, string];

const current = (state: GameState) => state.players[state.current]!.id;

const build = (state: GameState, a: string, b: string): Action => ({
  type: "build",
  player: current(state),
  track: trackId(a, b),
});

const upgrade = (state: GameState, name: Upgrade, train = 0): Action => ({
  type: "upgrade",
  player: current(state),
  train,
  upgrade: name,
});

const move = (state: GameState, a: string, b: string, train = 0): Action => ({
  type: "move",
  player: current(state),
  train,
  track: trackId(a, b),
});

const endTurn = (state: GameState): GameState =>
  must(state, { type: "endTurn", player: current(state) });

const pass = (state: GameState): GameState => endTurn(endTurn(state));

function errorOf(state: GameState, action: Action): ErrorCode | undefined {
  const before = structuredClone(state);
  const { error } = applyAction(state, action);
  expect(state).toEqual(before);
  return error?.code;
}

/** Player 0 at home in Kansas City, a capital. */
const atHome = (cash?: number, own: Pair[][] = []) =>
  inTurn(["Kansas City", "Dallas"], {
    own,
    cash: cash === undefined ? undefined : [cash],
  });

const player = (state: GameState) => state.players[0]!;
const train = (state: GameState, index = 0) => player(state).trains[index]!;

describe("building", () => {
  it("costs per space and earns a grant for each new city", () => {
    const start = atHome();
    const state = must(start, build(start, "Kansas City", "Omaha"));
    expect(player(state).cash).toBe(2200);
    expect(player(state).ledger.track).toBe(400);
    expect(player(state).ledger.grants).toBe(600);
    expect(ownerOf(state, trackId("Kansas City", "Omaha"))).toBe("p0");
    expect(state.phase).toMatchObject({ buildsLeft: 0 });
  });

  it("pays one grant when one end already has rail", () => {
    const start = atHome(undefined, [[["Kansas City", "St. Louis"]]]);
    const state = must(start, build(start, "St. Louis", "Memphis"));
    expect(player(state).ledger.grants).toBe(300);
    expect(player(state).cash).toBe(1900);
  });

  it("pays nothing for a city with a rival's rail", () => {
    const start = atHome(undefined, [
      [],
      [
        ["Kansas City", "Omaha"],
        ["Des Moines", "Omaha"],
      ],
    ]);
    const state = must(start, build(start, "Kansas City", "Des Moines"));
    expect(player(state).ledger.grants).toBe(0);
    expect(player(state).cash).toBe(1600);
  });

  it("needs the whole price before the grants", () => {
    const poor = atHome(399);
    expect(errorOf(poor, build(poor, "Kansas City", "Omaha"))).toBe(
      "cannot-afford",
    );
    const enough = atHome(400);
    const state = must(enough, build(enough, "Kansas City", "Omaha"));
    expect(player(state).cash).toBe(600);
  });

  it("counts home as network, even with no track", () => {
    const state = atHome();
    train(state).position = { at: "city", city: "Memphis" };
    const built = must(state, build(state, "Kansas City", "Omaha"));
    expect(ownerOf(built, trackId("Kansas City", "Omaha"))).toBe("p0");
  });

  it("may touch the network or a city a train stands in", () => {
    const network = atHome(undefined, [[["Kansas City", "St. Louis"]]]);
    must(network, build(network, "St. Louis", "Memphis"));

    const away = atHome();
    train(away).position = { at: "city", city: "Memphis" };
    must(away, build(away, "Memphis", "Jackson"));
    expect(errorOf(away, build(away, "Chicago", "Milwaukee"))).toBe(
      "not-allowed",
    );
  });

  it("does not count a city a train is only heading for", () => {
    const state = atHome();
    train(state).position = {
      at: "track",
      track: trackId("Memphis", "Jackson"),
      to: "Jackson",
      left: 1,
    };
    expect(errorOf(state, build(state, "Memphis", "Little Rock"))).toBe(
      "not-allowed",
    );
    expect(errorOf(state, build(state, "Jackson", "New Orleans"))).toBe(
      "not-allowed",
    );
  });

  it("refuses a track that is owned or off the board", () => {
    const state = atHome(undefined, [[], [["Kansas City", "Omaha"]]]);
    expect(errorOf(state, build(state, "Kansas City", "Omaha"))).toBe(
      "invalid-target",
    );
    expect(ownerOf(state, trackId("Kansas City", "Omaha"))).toBe("p1");
    expect(errorOf(state, build(state, "Denver", "Kansas City"))).toBe(
      "invalid-target",
    );
    expect(errorOf(state, { type: "build", player: "p0", track: 9999 })).toBe(
      "invalid-target",
    );
  });

  it("allows one a turn, or two with a crew from the next turn", () => {
    let state = atHome();
    state = must(state, build(state, "Kansas City", "Springfield"));
    expect(errorOf(state, build(state, "Kansas City", "Omaha"))).toBe(
      "not-allowed",
    );

    player(state).hasCrew = true;
    state = pass(state);
    state = must(state, build(state, "Kansas City", "Omaha"));
    state = must(state, build(state, "Omaha", "Des Moines"));
    expect(errorOf(state, build(state, "Kansas City", "Wichita"))).toBe(
      "not-allowed",
    );
  });

  it("works in the middle of a move, which then carries on", () => {
    let state = atHome(undefined, [[], [["Kansas City", "St. Louis"]]]);
    state = must(state, move(state, "Kansas City", "St. Louis"));
    expect(train(state).movesLeft).toBe(3);
    state = must(state, build(state, "St. Louis", "Memphis"));
    state = must(state, move(state, "St. Louis", "Memphis"));
    expect(train(state).position).toEqual({ at: "city", city: "Memphis" });
    expect(train(state).movesLeft).toBe(1);
    expect(player(state).ledger.tollsPaid).toBe(100);
  });

  it("can be used by a train right away", () => {
    let state = atHome();
    state = must(state, build(state, "Kansas City", "Springfield"));
    state = must(state, move(state, "Kansas City", "Springfield"));
    expect(train(state).position).toEqual({ at: "city", city: "Springfield" });
    expect(player(state).ledger.tollsPaid).toBe(0);
  });
});

describe("upgrades", () => {
  it("raises speed twice, leaving this turn's moves alone", () => {
    let state = atHome(3000);
    state = must(state, upgrade(state, "speed"));
    expect(train(state)).toMatchObject({ speed: 7, movesLeft: 5 });
    expect(player(state).cash).toBe(2000);

    state = pass(state);
    expect(train(state).movesLeft).toBe(7);
    state = must(state, upgrade(state, "speed"));
    expect(train(state)).toMatchObject({ speed: 10, movesLeft: 7 });
    expect(player(state).cash).toBe(0);
    expect(player(state).ledger.upgrades).toBe(3000);

    state = pass(state);
    player(state).cash = 5000;
    expect(errorOf(state, upgrade(state, "speed"))).toBe("not-allowed");
  });

  it("adds a third slot", () => {
    let state = atHome();
    state = must(state, upgrade(state, "slot"));
    expect(train(state).slots).toBe(3);
    state = pass(state);
    expect(errorOf(state, upgrade(state, "slot"))).toBe("not-allowed");
  });

  it("hires a crew for the next turn", () => {
    let state = atHome();
    state = must(state, upgrade(state, "crew"));
    expect(player(state).hasCrew).toBe(true);
    expect(state.phase).toMatchObject({ buildsLeft: 1 });
    state = pass(state);
    expect(state.phase).toMatchObject({ buildsLeft: 2 });
    expect(errorOf(state, upgrade(state, "crew"))).toBe("not-allowed");
  });

  it("buys a second train at home that works at once", () => {
    let state = atHome(3500, [[["Kansas City", "St. Louis"]]]);
    train(state).position = { at: "city", city: "Dallas" };
    state = must(state, upgrade(state, "train"));
    expect(train(state, 1)).toEqual(newTrain(state.rules, "Kansas City"));
    expect(player(state).cash).toBe(0);
    state.offers.Heartland![0]!.from = "Kansas City";
    state = must(state, {
      type: "claim",
      player: "p0",
      train: 1,
      ticket: state.offers.Heartland![0]!.id,
    });
    state = must(state, move(state, "Kansas City", "St. Louis", 1));
    expect(train(state, 1).movesLeft).toBe(3);

    state = pass(state);
    player(state).cash = 3500;
    train(state).position = { at: "city", city: "Kansas City" };
    expect(errorOf(state, upgrade(state, "train"))).toBe("not-allowed");
  });

  const prices: [Upgrade, number][] = [
    ["speed", 1000],
    ["slot", 750],
    ["crew", 1000],
    ["train", 3500],
  ];

  it.each(prices)("charges for %s", (name, price) => {
    const poor = atHome(price - 1);
    expect(errorOf(poor, upgrade(poor, name))).toBe("cannot-afford");
    const enough = atHome(price);
    const state = must(enough, upgrade(enough, name));
    expect(player(state).cash).toBe(0);
    expect(player(state).ledger.upgrades).toBe(price);
  });

  it.each(prices)("needs a train in a capital for %s", (name) => {
    const state = atHome(5000);
    train(state).position = { at: "city", city: "Omaha" };
    expect(errorOf(state, upgrade(state, name))).toBe("not-allowed");
    train(state).position = {
      at: "track",
      track: trackId("Kansas City", "Omaha"),
      to: "Omaha",
      left: 1,
    };
    expect(errorOf(state, upgrade(state, name))).toBe("not-allowed");
    train(state).position = { at: "city", city: "Chicago" };
    must(state, upgrade(state, name));
  });

  it("works with no moves left", () => {
    const state = atHome();
    train(state).movesLeft = 0;
    expect(train(must(state, upgrade(state, "speed"))).speed).toBe(7);
  });

  it("allows one a turn", () => {
    let state = atHome(5000);
    state = must(state, upgrade(state, "slot"));
    expect(errorOf(state, upgrade(state, "speed"))).toBe("not-allowed");
  });

  it.each([-1, 1, 99, 0.5, NaN])("refuses train %s", (index) => {
    const state = atHome(5000);
    expect(errorOf(state, upgrade(state, "crew", index))).toBe(
      "invalid-target",
    );
  });

  it("refuses an upgrade name wrapped in a list, charging nothing", () => {
    const state = atHome(5000);
    const wrapped = ["speed"] as unknown as Upgrade;
    expect(errorOf(state, upgrade(state, wrapped))).toBe("invalid-target");
  });

  it.each(["warp", "constructor", "__proto__"])("refuses %s", (name) => {
    const state = atHome(5000);
    expect(errorOf(state, upgrade(state, name as Upgrade))).toBe(
      "invalid-target",
    );
  });
});

describe("legalActions with builds and upgrades", () => {
  it("offers only what works, including both", () => {
    const state = atHome(5000);
    const actions = legalActions(state);
    for (const action of actions)
      expect(applyAction(state, action).error).toBeUndefined();
    expect(actions).toContainEqual(build(state, "Kansas City", "Omaha"));
    for (const name of ["speed", "slot", "crew", "train"] as const)
      expect(actions).toContainEqual(upgrade(state, name));
  });
});

describe("messages", () => {
  const messageOf = (state: GameState, action: Action) =>
    applyAction(state, action).error?.message;

  it("gives the price of a track and when grants are paid", () => {
    const state = inTurn(["Kansas City", "Dallas"], { cash: [399, 2000] });
    expect(messageOf(state, build(state, "Kansas City", "Omaha"))).toBe(
      "You need $400 in cash. Land grants are paid after you build.",
    );
  });

  it.each([
    ["speed", "That train is already at top speed."],
    ["slot", "That train already has every ticket slot."],
    ["crew", "You already have a second crew."],
    ["train", "You already have the most trains allowed."],
  ] as const)("names the %s limit", (name, message) => {
    const state = inTurn(["Kansas City", "Dallas"], { cash: [9999, 0] });
    const owner = state.players[0]!;
    owner.hasCrew = true;
    owner.trains[0]!.speed = 10;
    owner.trains[0]!.slots = 3;
    owner.trains.push(newTrain(state.rules, "Kansas City"));
    expect(messageOf(state, upgrade(state, name))).toBe(message);
  });
});
