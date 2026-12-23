import { describe, expect, it } from "vitest";
import type { Cargo, CityId } from "../data/railMap.ts";
import { applyAction } from "./apply.ts";
import { changesBetween } from "./changes.ts";
import { legalActions } from "./legal.ts";
import { drawOrder } from "./orders.ts";
import { newTrain } from "./setup.ts";
import {
  expectSound,
  inTurn,
  must,
  trackId,
  withCargo,
  withOffer,
  withOrder,
} from "./testUtils.ts";
import type { Action, GameState, PlayerId } from "./types.ts";

const load = (player: PlayerId = "p0", train = 0): Action => ({
  type: "load",
  player,
  train,
});
const deliver = (train = 0): Action => ({
  type: "deliver",
  player: "p0",
  train,
});
const dump = (cargo: Cargo, train = 0): Action => ({
  type: "dump",
  player: "p0",
  train,
  cargo,
});
const end = (player: PlayerId): Action => ({ type: "endTurn", player });

const start = (home: CityId = "St. Louis") => inTurn([home, "Dallas"]);

const player = (state: GameState) => state.players[0]!;
const train = (state: GameState, index = 0) => player(state).trains[index]!;
const refusal = (state: GameState, action: Action) =>
  applyAction(state, action).error;

/** A second train for player 0, beside the first. */
function twoTrains(state: GameState): GameState {
  const next = structuredClone(state);
  const { trains, ledger } = player(next);
  trains.push(newTrain(next.rules, player(next).home!));
  player(next).cash -= next.rules.secondTrainCost;
  ledger.upgrades += next.rules.secondTrainCost;
  return next;
}

function withSlots(state: GameState, slots: number): GameState {
  const next = structuredClone(state);
  train(next).slots = slots;
  player(next).cash -= next.rules.slotCost;
  player(next).ledger.upgrades += next.rules.slotCost;
  return next;
}

const rich = (home: CityId = "St. Louis") =>
  inTurn([home, "Dallas"], { cash: [9000] });

describe("loading", () => {
  it("takes what the city makes, free, with no moves left", () => {
    const state = start();
    train(state).movesLeft = 0;
    const next = must(state, load());
    expect(train(next).cargo).toStrictEqual(["logs"]);
    expect(player(next).cash).toBe(player(state).cash);
    expect(next.phase).toMatchObject({ taken: { "St. Louis": 1 } });
  });

  it("gives 1 load per turn, and another next turn", () => {
    let state = must(start(), load());
    expect(refusal(state, load())?.code).toBe("not-allowed");
    state = must(must(state, end("p0")), end("p1"));
    expect(train(must(state, load())).cargo).toStrictEqual(["logs", "logs"]);
  });

  it("gives 2 at a capital", () => {
    const state = must(must(start("Kansas City"), load()), load());
    expect(train(state).cargo).toStrictEqual(["logs", "logs"]);
    expect(state.phase).toMatchObject({ taken: { "Kansas City": 2 } });
  });

  it("counts both of a player's trains together, but not a rival's", () => {
    let state = twoTrains(inTurn(["St. Louis", "St. Louis"], { cash: [9000] }));
    state = must(state, load("p0", 0));
    expect(refusal(state, load("p0", 1))?.code).toBe("not-allowed");
    state = must(state, end("p0"));
    state = must(state, load("p1"));
    expect(state.players[1]!.trains[0]!.cargo).toStrictEqual(["logs"]);
  });

  it("gives a second load as soon as the region is connected", () => {
    let state = inTurn(["Milwaukee", "Dallas"], {
      own: [
        [
          ["Chicago", "Milwaukee"],
          ["Milwaukee", "Grand Rapids"],
          ["Grand Rapids", "Detroit"],
          ["Chicago", "Indianapolis"],
        ],
      ],
    });
    state = must(state, load());
    expect(refusal(state, load())?.code).toBe("not-allowed");
    const track = trackId("Milwaukee", "Green Bay");
    state = must(state, { type: "build", player: "p0", track });
    state = must(state, load());
    expect(train(state).cargo).toStrictEqual(["grain", "grain"]);
  });
});

describe("delivering", () => {
  const ready = () =>
    withCargo(withOrder(withSlots(start(), 3), "St. Louis", "coal", 2), 0, 0, [
      "coal",
      "coal",
      "oil",
    ]);

  it("pays for the whole order and deals a new one", () => {
    const state = ready();
    const next = must(state, deliver());
    expect(player(next).cash).toBe(player(state).cash + 1000);
    expect(player(next).ledger.deliveries).toBe(1000);
    expect(player(next).delivered).toBe(player(state).delivered + 2);
    expect(train(next).cargo).toStrictEqual(["oil"]);
    const [order, rng] = drawOrder(state.rules, "logs", "coal", state.rng);
    expect(next.orders["St. Louis"]).toStrictEqual(order);
    expect(next.rng).toBe(rng);
    expect(["coal", "logs"]).not.toContain(order.cargo);
    expectSound(next);
  });

  it("pays double for the specialty of a connected region", () => {
    let state = inTurn(["Kansas City", "Dallas"], {
      own: [
        [
          ["Kansas City", "St. Louis"],
          ["Kansas City", "Omaha"],
          ["Kansas City", "Des Moines"],
          ["Kansas City", "Wichita"],
          ["Kansas City", "Springfield"],
          ["St. Louis", "Chicago"],
        ],
      ],
    });
    train(state).position = { at: "city", city: "Chicago" };
    state = withCargo(withOrder(state, "Chicago", "logs", 2), 0, 0, [
      "logs",
      "logs",
    ]);
    const next = must(state, deliver());
    expect(player(next).cash).toBe(player(state).cash + 2000);
    expect(player(next).ledger.deliveries).toBe(2000);
    expect(changesBetween(state, next)).toStrictEqual([
      {
        kind: "filled",
        player: "p0",
        city: "Chicago",
        order: { cargo: "logs", loads: 2 },
        pay: 2000,
      },
    ]);
  });

  it("does not take part of an order", () => {
    const state = withCargo(withOrder(start(), "St. Louis", "coal", 2), 0, 0, [
      "coal",
    ]);
    expect(refusal(state, deliver())?.code).toBe("not-allowed");
  });

  it("does not combine two trains", () => {
    let state = withOrder(twoTrains(rich()), "St. Louis", "coal", 2);
    state = withCargo(state, 0, 0, ["coal"]);
    state = withCargo(state, 0, 1, ["coal"]);
    for (const index of [0, 1])
      expect(refusal(state, deliver(index))?.code).toBe("not-allowed");
  });

  it("does not deliver by itself on arrival", () => {
    let state = inTurn(["Dallas", "Chicago"], {
      own: [[["Dallas", "Houston"]]],
    });
    state = withCargo(withOrder(state, "Houston", "coal", 1), 0, 0, ["coal"]);
    const track = trackId("Dallas", "Houston");
    const next = must(state, { type: "move", player: "p0", train: 0, track });
    expect(train(next).position).toStrictEqual({ at: "city", city: "Houston" });
    expect(train(next).cargo).toStrictEqual(["coal"]);
    expect(player(next).ledger.deliveries).toBe(0);
  });

  it("can fill the city's next order straight away", () => {
    let state = must(ready(), deliver());
    state = withOrder(state, "St. Louis", "oil", 1);
    state = must(state, deliver());
    expect(train(state).cargo).toStrictEqual([]);
    expect(player(state).ledger.deliveries).toBe(1400);
    expectSound(state);
  });
});

describe("throwing away", () => {
  it("throws one load away, at any time on your turn, even partway along a track", () => {
    const state = withCargo(start(), 0, 0, ["coal", "coal"]);
    train(state).movesLeft = 0;
    train(state).position = {
      at: "track",
      track: trackId("St. Louis", "Kansas City"),
      to: "Kansas City",
      left: 1,
    };
    const next = must(state, dump("coal"));
    expect(train(next).cargo).toStrictEqual(["coal"]);
    expect(player(next).cash).toBe(player(state).cash);
  });
});

describe("the cargo actions offered", () => {
  it("are one load and one delivery a train, and one dump a cargo", () => {
    const state = withCargo(
      withOrder(withSlots(rich(), 3), "St. Louis", "coal", 2),
      0,
      0,
      ["coal", "coal"],
    );
    const offered = legalActions(state).filter(({ type }) =>
      ["load", "deliver", "dump"].includes(type),
    );
    expect(offered).toStrictEqual([load(), deliver(), dump("coal")]);
  });
});

describe("refusals", () => {
  const onTrack = () => {
    const state = start();
    train(state).position = {
      at: "track",
      track: trackId("St. Louis", "Kansas City"),
      to: "Kansas City",
      left: 1,
    };
    return state;
  };
  const taken = () => must(start(), load());

  it.each<[string, GameState, Action, string, string]>([
    [
      "loading on a track",
      onTrack(),
      load(),
      "not-allowed",
      "That train is not in a city.",
    ],
    [
      "delivering on a track",
      onTrack(),
      deliver(),
      "not-allowed",
      "That train is not in a city.",
    ],
    [
      "loading with full slots",
      withCargo(start(), 0, 0, ["coal", "oil"]),
      load(),
      "not-allowed",
      "That train has no room left.",
    ],
    [
      "loading past the limit",
      taken(),
      load(),
      "not-allowed",
      "St. Louis has no more logs for you this turn.",
    ],
    [
      "delivering too few",
      withOrder(start(), "St. Louis", "coal", 2),
      deliver(),
      "not-allowed",
      "St. Louis wants 2 loads of coal.",
    ],
    [
      "delivering none of one",
      withOrder(start(), "St. Louis", "coal", 1),
      deliver(),
      "not-allowed",
      "St. Louis wants 1 load of coal.",
    ],
    [
      "dumping what is not aboard",
      start(),
      dump("coal"),
      "not-allowed",
      "That train carries no coal.",
    ],
    [
      "dumping an unknown cargo",
      start(),
      dump("gold" as Cargo),
      "invalid-target",
      "There is no such cargo.",
    ],
  ])("refuses %s", (_case, state, action, code, message) => {
    expect(refusal(state, action)).toStrictEqual({ code, message });
  });

  it("counts loads against the slots when claiming a ticket", () => {
    const { state, ticket } = withOffer(start(), "St. Louis", "Omaha");
    const full = withCargo(state, 0, 0, ["coal", "oil"]);
    const claim = {
      type: "claim",
      player: "p0",
      train: 0,
      ticket: ticket.id,
    } as const;
    expect(refusal(full, claim)?.code).toBe("not-allowed");
  });

  it("counts tickets against the slots when loading", () => {
    const { state, ticket } = withOffer(start(), "St. Louis", "Omaha");
    train(state).tickets = [ticket, { ...ticket, id: ticket.id + 1 }];
    expect(refusal(state, load())?.message).toBe(
      "That train has no room left.",
    );
  });
});
