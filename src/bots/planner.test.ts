import { describe, expect, it } from "vitest";
import type { Cargo, CityId } from "../data/railMap.ts";
import { boardOf, newTrain, type GameState } from "../engine/index.ts";
import { deepFreeze, inTurn, trackId } from "../engine/testUtils.ts";
import { planTrain } from "./planner.ts";
import type { BotStyle } from "./styles.ts";

type Pair = [CityId, CityId];

const toChicago: Pair[] = [
  ["Kansas City", "St. Louis"],
  ["St. Louis", "Chicago"],
];
const kansasForks: Pair[] = [
  ["Kansas City", "St. Louis"],
  ["Kansas City", "Wichita"],
];

/** Every other city wants something out of reach. */
function scene(
  options: {
    home?: CityId;
    own?: Pair[][];
    cash?: number;
    round?: number;
    slots?: number;
    held?: Cargo[];
    wants?: Record<CityId, [Cargo, number]>;
  } = {},
): GameState {
  const { held = [], wants = {} } = options;
  const state = inTurn([options.home ?? "Kansas City", "Dallas"], {
    own: options.own ?? [toChicago],
    cash: [options.cash ?? 0],
    round: options.round,
  });
  for (const { id, makes } of boardOf(state).cities.values())
    state.orders[id] =
      makes === "oil"
        ? { cargo: "grain", loads: 3, since: 1 }
        : { cargo: "oil", loads: 1, since: 1 };
  for (const [city, [cargo, loads]] of Object.entries(wants))
    state.orders[city] = { cargo, loads, since: 1 };
  const train = state.players[0]!.trains[0]!;
  train.slots = options.slots ?? 2;
  train.cargo = held;
  return state;
}

const plan = (
  state: GameState,
  style: BotStyle = "roamer",
  last: CityId | null = null,
) => planTrain(state, 0, style, last);

describe("planTrain", () => {
  it("prefers the order that has waited longer", () => {
    const state = scene({
      own: [kansasForks],
      held: ["ore"],
      round: 6,
      wants: { "St. Louis": ["ore", 1], Wichita: ["ore", 1] },
    });
    state.rules.orderGrowth = 200;
    const waitingIn = (city: CityId) => {
      const next = structuredClone(state);
      for (const order of Object.values(next.orders)) order.since = 6;
      next.orders[city]!.since = 1;
      return plan(next)?.target;
    };
    expect(waitingIn("St. Louis")).toBe("St. Louis");
    expect(waitingIn("Wichita")).toBe("Wichita");
  });

  it("delivers what it holds", () => {
    const state = scene({ held: ["ore"], wants: { Chicago: ["ore", 1] } });
    expect(plan(state)).toStrictEqual({
      target: "Chicago",
      act: "deliver",
      route: {
        time: 5,
        value: 0,
        cash: 0,
        firstTrack: trackId("Kansas City", "St. Louis"),
      },
    });
  });

  it("loads where it stands when someone wants it", () => {
    const state = scene({ wants: { Chicago: ["logs", 1] } });
    expect(plan(state)).toMatchObject({
      target: "Kansas City",
      act: "load",
      route: { time: 0, firstTrack: null },
    });
  });

  it("collects a full order before leaving", () => {
    const state = scene({ held: ["logs"], wants: { Chicago: ["logs", 2] } });
    expect(plan(state)).toMatchObject({ target: "Kansas City", act: "load" });
  });

  it("passes a small sale to fill a big one", () => {
    const state = scene({
      slots: 3,
      held: ["ore", "ore", "ore"],
      wants: { "St. Louis": ["ore", 1], Chicago: ["ore", 3] },
    });
    expect(plan(state)).toMatchObject({ target: "Chicago", act: "deliver" });
  });

  it("makes a small sale on the way when it has a load to spare", () => {
    const state = scene({
      held: ["ore", "ore"],
      wants: { "St. Louis": ["ore", 1], Chicago: ["ore", 1] },
    });
    expect(plan(state)).toMatchObject({ target: "St. Louis", act: "deliver" });
  });

  /** Two sales, with moves left for only one of them. */
  const oneOf = (options: Parameters<typeof scene>[0]) => {
    const state = scene({ own: [kansasForks], round: 20, ...options });
    state.finalRound = 20;
    state.players[0]!.trains[0]!.movesLeft = 2;
    return state;
  };

  it("a homebody prefers a sale near home that a roamer passes up", () => {
    const state = oneOf({
      own: [toChicago, [["Kansas City", "Tulsa"]]],
      cash: 100,
      held: ["ore", "ore"],
      wants: { "St. Louis": ["ore", 1], Tulsa: ["ore", 2] },
    });
    expect(plan(state, "homebody")?.target).toBe("St. Louis");
    expect(plan(state, "roamer")?.target).toBe("Tulsa");
  });

  it("a hauler prefers a big order that a roamer passes up", () => {
    const state = oneOf({
      held: ["ore", "ore"],
      wants: { "St. Louis": ["ore", 1], Wichita: ["ore", 2] },
    });
    state.rules.orderPay1 = 900;
    expect(plan(state, "hauler")?.target).toBe("Wichita");
    expect(plan(state, "roamer")?.target).toBe("St. Louis");
  });

  it("a specialist prefers to sell its own cargo", () => {
    const state = oneOf({
      held: ["ore", "logs"],
      wants: { "St. Louis": ["ore", 1], Wichita: ["logs", 1] },
    });
    expect(plan(state, "specialist")?.target).toBe("Wichita");
    expect(plan(state, "roamer")?.target).toBe("St. Louis");
  });

  it("counts double pay for a connected specialty", () => {
    const own: Pair[] = [
      ...kansasForks,
      ["Kansas City", "Omaha"],
      ["Kansas City", "Des Moines"],
      ["Kansas City", "Springfield"],
    ];
    const options = {
      held: ["ore", "logs"] as Cargo[],
      wants: {
        "St. Louis": ["ore", 1],
        Wichita: ["logs", 1],
      } as Record<CityId, [Cargo, number]>,
    };
    expect(plan(oneOf({ ...options, own: [own] }))?.target).toBe("Wichita");
    expect(plan(oneOf({ ...options, own: [own.slice(0, -1)] }))?.target).toBe(
      "St. Louis",
    );
  });

  it("loads nothing nobody wants", () => {
    // One load of logs is wanted, and it is already aboard.
    const state = scene({
      held: ["logs"],
      wants: { Wichita: ["logs", 1] },
      own: [kansasForks],
    });
    expect(plan(state)).toMatchObject({ target: "Wichita", act: "deliver" });
  });

  it("does not load for an order bigger than its slots", () => {
    const state = scene({ wants: { Chicago: ["logs", 3] } });
    expect(plan(state)).toBeNull();
    state.players[0]!.trains[0]!.slots = 3;
    expect(plan(state)).toMatchObject({ target: "Kansas City", act: "load" });
  });

  it("loads nothing with full slots", () => {
    const state = scene({
      held: ["ore", "grain"],
      wants: { Chicago: ["ore", 1], Milwaukee: ["logs", 1] },
      own: [[...toChicago, ["Chicago", "Milwaukee"]]],
    });
    expect(plan(state)).toMatchObject({ target: "Chicago", act: "deliver" });
  });

  it("has no plan with nothing to sell or load", () => {
    expect(plan(scene())).toBeNull();
  });

  it("does not chase a delivery it cannot reach before the last round", () => {
    const state = scene({
      round: 20,
      held: ["ore"],
      wants: { Chicago: ["ore", 1] },
    });
    state.finalRound = 20;
    expect(plan(state)).not.toBeNull();
    state.players[0]!.trains[0]!.movesLeft = 4;
    expect(plan(state)).toBeNull();
    state.finalRound = 21;
    expect(plan(state)).not.toBeNull();
  });

  describe("past a city's limit", () => {
    /** St. Louis has given its one load this turn. */
    const taken = () => {
      const state = scene({
        home: "St. Louis",
        held: ["logs"],
        wants: { Chicago: ["logs", 2] },
        own: [[["St. Louis", "Chicago"]]],
      });
      state.phase = {
        kind: "turn",
        buildsLeft: 1,
        upgraded: false,
        taken: { "St. Louis": 1 },
      };
      return state;
    };

    it("waits for the next turn", () => {
      expect(plan(taken())).toMatchObject({ target: "St. Louis", act: "load" });
    });

    it("has no plan when there is no next turn", () => {
      const state = taken();
      state.finalRound = state.round;
      expect(plan(state)).toBeNull();
    });

    it("loses the moves left this turn by waiting", () => {
      // Chicago is 3 spaces away, so 2 turns are enough only by waiting.
      const state = taken();
      state.finalRound = state.round + 1;
      expect(plan(state)).not.toBeNull();
      state.players[0]!.trains[0]!.speed = 2;
      expect(plan(state)).toBeNull();
    });
  });

  it("counts the pay of one delivery toward the tolls of the next", () => {
    const state = scene({
      own: [kansasForks, [["St. Louis", "Chicago"]]],
      slots: 3,
      held: ["ore", "grain", "grain"],
      wants: {
        "St. Louis": ["ore", 1],
        Wichita: ["ore", 1],
        Chicago: ["grain", 2],
      },
    });
    state.rules.orderPay2 = 5000;
    const target = () => plan(state, "roamer", "Wichita")?.target;
    state.rules.toll = 401;
    expect(target()).toBe("Wichita");
    state.rules.toll = 400;
    expect(target()).toBe("St. Louis");
  });

  it("takes the long way on own track when building does not pay", () => {
    const state = scene({
      own: [
        [
          ["Kansas City", "Des Moines"],
          ["Des Moines", "Chicago"],
          ["Chicago", "St. Louis"],
        ],
      ],
      cash: 2000,
      round: 12,
      held: ["ore"],
      wants: { "St. Louis": ["ore", 1] },
    });
    // Too dear to build at all.
    state.rules.trackCostPerSpace = 2000;
    expect(plan(state)?.route).toStrictEqual({
      time: 8,
      value: 0,
      cash: 0,
      firstTrack: trackId("Kansas City", "Des Moines"),
    });
  });

  it("builds at a loss when nothing else is possible", () => {
    const state = scene({
      own: [[], [["St. Louis", "Memphis"]]],
      cash: 400,
      round: 12,
      held: ["ore"],
      wants: { "St. Louis": ["ore", 1] },
    });
    state.rules.orderPay1 = 50;
    state.rules.landGrant = 0;
    state.finalRound = 12;
    expect(plan(state)).toMatchObject({
      target: "St. Louis",
      act: "deliver",
      route: { cash: 400, firstTrack: trackId("Kansas City", "St. Louis") },
    });
  });

  it("sticks with its last target when the choice is close", () => {
    const state = oneOf({
      held: ["ore", "ore"],
      wants: { "St. Louis": ["ore", 1], Wichita: ["ore", 1] },
    });
    expect(plan(state, "roamer", null)?.target).toBe("St. Louis");
    expect(plan(state, "roamer", "Wichita")?.target).toBe("Wichita");
  });

  it("sticks with its last target when both choices lose money", () => {
    const state = scene({
      own: [[]],
      cash: 400,
      held: ["ore"],
      wants: { "St. Louis": ["ore", 1], Wichita: ["ore", 1] },
    });
    state.rules.orderPay1 = 50;
    state.rules.landGrant = 0;
    state.finalRound = state.round;
    for (const last of ["St. Louis", "Wichita"])
      expect(plan(state, "roamer", last)?.target).toBe(last);
  });

  it("leaves a load to the other train if that is heading there", () => {
    const state = scene({ wants: { "Kansas City": ["grain", 1] } });
    state.players[0]!.trains.push(newTrain(state.rules, "St. Louis"));
    const second = (other: CityId | null) =>
      planTrain(state, 1, "roamer", null, other);
    expect(second(null)).toMatchObject({ target: "Chicago", act: "load" });
    expect(second("St. Louis")).toMatchObject({ target: "Chicago" });
    expect(second("Chicago")).toBeNull();

    // Even when it is already there.
    state.players[0]!.trains[1]!.position = { at: "city", city: "Chicago" };
    expect(second(null)).toMatchObject({ target: "Chicago", act: "load" });
    expect(second("Chicago")).toBeNull();
  });

  it("refuses to plan for a train partway along a track", () => {
    const state = scene();
    state.players[0]!.trains[0]!.position = {
      at: "track",
      track: trackId("Kansas City", "St. Louis"),
      to: "St. Louis",
      left: 1,
    };
    expect(() => plan(state)).toThrow(/in a city/);
  });

  it("never writes to the state it is given", () => {
    const state = scene({
      held: ["logs"],
      wants: { Chicago: ["logs", 2] },
    });
    deepFreeze(state);
    expect(() =>
      planTrain(state, 0, "roamer", "Chicago", "St. Louis"),
    ).not.toThrow();
  });
});
