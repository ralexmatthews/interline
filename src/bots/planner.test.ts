import { describe, expect, it } from "vitest";
import type { GameState, Ticket } from "../engine/index.ts";
import { boardOf, newTrain } from "../engine/index.ts";
import { deepFreeze, inTurn, trackId, withOffer } from "../engine/testUtils.ts";
import { planTrain } from "./planner.ts";

type Pair = [string, string];

const toChicago: Pair[] = [
  ["Kansas City", "St. Louis"],
  ["St. Louis", "Chicago"],
];

/** Player 0's train is in its home, with only these tickets around. */
function scene(options: {
  home?: string;
  own?: Pair[][];
  cash?: number;
  round?: number;
  held?: Pair[];
  offered?: Pair[];
}): { state: GameState; offered: Ticket[] } {
  let state = inTurn([options.home ?? "Kansas City", "Dallas"], {
    own: options.own ?? [toChicago],
    cash: [options.cash ?? 2000],
    round: options.round,
  });
  const make = ([from, to]: Pair): Ticket => {
    const made = withOffer(state, from, to);
    state = made.state;
    return made.ticket;
  };
  const held = (options.held ?? []).map(make);
  const offered = (options.offered ?? []).map(make);
  const { cities } = boardOf(state);
  for (const region of Object.keys(state.offers))
    state.offers[region] = offered.filter(
      ({ from }) => cities.get(from)!.region === region,
    );
  state.players[0]!.trains[0]!.tickets = held;
  return { state, offered };
}

describe("planTrain", () => {
  it("heads for the destination of the ticket it holds", () => {
    const { state } = scene({ held: [["Kansas City", "Chicago"]] });
    expect(planTrain(state, 0, "balanced", null)).toStrictEqual({
      target: "Chicago",
      pickup: null,
      route: {
        time: 5,
        value: 0,
        cash: 0,
        firstTrack: trackId("Kansas City", "St. Louis"),
      },
    });
  });

  it("picks up a ticket in the city it is in", () => {
    const { state, offered } = scene({ offered: [["Kansas City", "Chicago"]] });
    expect(planTrain(state, 0, "balanced", null)).toMatchObject({
      target: "Kansas City",
      pickup: offered[0]!.id,
    });
  });

  it("stops on the way for another ticket", () => {
    const { state, offered } = scene({
      held: [["Kansas City", "Chicago"]],
      offered: [["St. Louis", "Chicago"]],
    });
    expect(planTrain(state, 0, "balanced", null)).toMatchObject({
      target: "St. Louis",
      pickup: offered[0]!.id,
      route: { firstTrack: trackId("Kansas City", "St. Louis") },
    });
  });

  it("picks up nothing with full slots", () => {
    const { state } = scene({
      held: [
        ["Kansas City", "Chicago"],
        ["Springfield", "Chicago"],
      ],
      offered: [["Kansas City", "Chicago"]],
    });
    expect(planTrain(state, 0, "balanced", null)).toMatchObject({
      target: "Chicago",
      pickup: null,
    });
  });

  it("has no plan without tickets", () => {
    expect(planTrain(scene({}).state, 0, "balanced", null)).toBeNull();
  });

  it.each(["held", "offered"] as const)(
    "ignores a %s ticket it cannot deliver in time",
    (where) => {
      const { state } = scene({
        round: 20,
        [where]: [["Kansas City", "Chicago"]],
      });
      state.finalRound = 20;
      expect(planTrain(state, 0, "balanced", null)).not.toBeNull();
      state.players[0]!.trains[0]!.movesLeft = 4;
      expect(planTrain(state, 0, "balanced", null)).toBeNull();
    },
  );

  it("counts the pay of one delivery toward the tolls of the next", () => {
    const { state } = scene({
      own: [
        [
          ["Kansas City", "St. Louis"],
          ["Kansas City", "Wichita"],
        ],
        [["St. Louis", "Chicago"]],
      ],
      cash: 0,
      held: [
        ["Kansas City", "St. Louis"],
        ["Kansas City", "Wichita"],
      ],
    });
    const { tickets } = state.players[0]!.trains[0]!;
    tickets[1]!.payout = 300;
    const target = () => planTrain(state, 0, "balanced", null)?.target;
    expect(target()).toBe("Wichita");
    // Only the St. Louis pay covers the toll on the way to Chicago.
    tickets.push({ ...tickets[0]!, id: 999, to: "Chicago", payout: 1000 });
    expect(target()).toBe("St. Louis");
  });

  it("takes the long way on own track when building does not pay", () => {
    const { state } = scene({
      own: [
        [
          ["Kansas City", "Des Moines"],
          ["Des Moines", "Chicago"],
          ["Chicago", "St. Louis"],
        ],
      ],
      round: 12,
      held: [["Kansas City", "St. Louis"]],
    });
    expect(planTrain(state, 0, "balanced", null)?.route).toStrictEqual({
      time: 8,
      value: 0,
      cash: 0,
      firstTrack: trackId("Kansas City", "Des Moines"),
    });
  });

  it("builds at a loss when nothing else is possible", () => {
    const { state } = scene({
      own: [[], [["St. Louis", "Memphis"]]],
      round: 12,
      held: [["Kansas City", "St. Louis"]],
    });
    state.players[0]!.trains[0]!.tickets[0]!.payout = 50;
    expect(planTrain(state, 0, "balanced", null)).toMatchObject({
      target: "St. Louis",
      route: { cash: 400, firstTrack: trackId("Kansas City", "St. Louis") },
    });
  });

  it("sticks with its last target when the choice is close", () => {
    // Both destinations are 2 spaces away.
    const { state } = scene({
      own: [
        [
          ["Kansas City", "St. Louis"],
          ["Kansas City", "Wichita"],
        ],
      ],
      round: 20,
      held: [
        ["Kansas City", "St. Louis"],
        ["Kansas City", "Wichita"],
      ],
    });
    state.players[0]!.trains[0]!.movesLeft = 2;
    const target = (last: string | null) =>
      planTrain(state, 0, "balanced", last)?.target;
    expect(target(null)).toBe("St. Louis");
    expect(target("Wichita")).toBe("Wichita");
  });

  it("leaves a ticket to the other train if that is heading there", () => {
    const { state, offered } = scene({
      offered: [["St. Louis", "Chicago"]],
    });
    state.players[0]!.trains.push(newTrain(state.rules, "Kansas City"));
    const plan = (train: number, other: string | null) =>
      planTrain(state, train, "balanced", null, other);
    expect(plan(1, null)?.pickup).toBe(offered[0]!.id);
    expect(plan(1, "Chicago")?.pickup).toBe(offered[0]!.id);
    expect(plan(1, "St. Louis")).toBeNull();

    state.players[0]!.trains[1]!.position = { at: "city", city: "St. Louis" };
    expect(plan(1, "St. Louis")?.pickup).toBe(offered[0]!.id);
  });

  it("ignores tickets that start more than 12 spaces away", () => {
    const north: Pair[] = [
      ["Dallas", "Tulsa"],
      ["Kansas City", "Tulsa"],
      ["Kansas City", "Des Moines"],
      ["Des Moines", "Milwaukee"],
      ["Milwaukee", "Green Bay"],
    ];
    const plan = (home: string) =>
      planTrain(
        scene({
          home,
          own: [[["Dallas", "San Antonio"], ...north]],
          offered: [["Green Bay", "Kansas City"]],
        }).state,
        0,
        "balanced",
        null,
      );
    expect(plan("Dallas")?.target).toBe("Green Bay");
    expect(plan("San Antonio")).toBeNull();
  });

  it("weighs long and short tickets by style", () => {
    const { state, offered } = scene({
      offered: [
        ["Kansas City", "Chicago"],
        ["Kansas City", "St. Louis"],
      ],
    });
    const [long, short] = offered.map(({ id }) => id);
    const pickup = () => planTrain(state, 0, "localLooper", null)?.pickup;
    expect(planTrain(state, 0, "balanced", null)?.pickup).toBe(long);
    expect(pickup()).toBe(short);
    state.rules.longTicketFrom = 6;
    expect(pickup()).toBe(long);
  });

  it("refuses to plan for a train partway along a track", () => {
    const { state } = scene({});
    state.players[0]!.trains[0]!.position = {
      at: "track",
      track: trackId("Kansas City", "St. Louis"),
      to: "St. Louis",
      left: 1,
    };
    expect(() => planTrain(state, 0, "balanced", null)).toThrow(/in a city/);
  });
});

describe("planTrain with frozen input", () => {
  it("never writes to the state it is given", () => {
    const { state } = scene({
      held: [["Kansas City", "Chicago"]],
      offered: [["St. Louis", "Chicago"]],
    });
    deepFreeze(state);
    expect(() =>
      planTrain(state, 0, "balanced", "Chicago", "St. Louis"),
    ).not.toThrow();
  });
});
