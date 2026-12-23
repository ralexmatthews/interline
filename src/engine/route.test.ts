import { describe, expect, it } from "vitest";
import { playGame } from "../bots/play.ts";
import type { CityId, TrackId } from "../data/railMap.ts";
import { otherEnd } from "../data/railMap.ts";
import { checkAction } from "./check.ts";
import { boardOf, ownerOf } from "./network.ts";
import { nextInt } from "./rng.ts";
import { planRoutes, type RouteChoices, type TripRoute } from "./route.ts";
import { trackCost } from "./rules.ts";
import { inTurn, must, newGame, trackId } from "./testUtils.ts";
import type { GameState } from "./types.ts";

const plan = (state: GameState, ...stops: CityId[]): RouteChoices =>
  planRoutes(state, 0, stops)!;

const cities = (route: TripRoute): CityId[] => route.steps.map((s) => s.to);

const costOf = (route: TripRoute): number =>
  route.trackCost + Object.values(route.tolls).reduce((a, b) => a + b, 0);

describe("planRoutes", () => {
  it("rides your own track for free", () => {
    const state = inTurn(["Dallas", "Chicago"], {
      own: [[["Dallas", "Houston"]]],
    });
    const { fastest, cheapest } = plan(state, "Houston");
    expect(fastest).toStrictEqual({
      steps: [
        {
          track: trackId("Dallas", "Houston"),
          from: "Dallas",
          to: "Houston",
          owner: "p0",
        },
      ],
      spaces: 2,
      turns: 1,
      tolls: {},
      trackCost: 0,
      grants: 0,
      short: 0,
      tooLate: false,
    });
    expect(cheapest).toStrictEqual(fastest);
  });

  it("has nothing to ride when the train is already there", () => {
    const { fastest } = plan(inTurn(["Dallas", "Chicago"]), "Dallas");
    expect(fastest).toMatchObject({ steps: [], spaces: 0, turns: 1 });
  });

  it("offers a rival's quick track and your own slower one", () => {
    const state = inTurn(["Dallas", "Chicago"], {
      own: [
        [
          ["Dallas", "Tulsa"],
          ["Tulsa", "Springfield"],
          ["Springfield", "Little Rock"],
        ],
        [["Dallas", "Little Rock"]],
      ],
    });
    const { fastest, cheapest } = plan(state, "Little Rock");
    expect(fastest).toMatchObject({ spaces: 3, turns: 1, tolls: { p1: 100 } });
    expect(cheapest).toMatchObject({ spaces: 6, turns: 2, tolls: {} });
  });

  it("charges one toll for each rival track entered", () => {
    const state = inTurn(["Dallas", "Chicago"], {
      own: [
        [],
        [
          ["Dallas", "Jackson"],
          ["Jackson", "Mobile"],
        ],
      ],
    });
    expect(plan(state, "Mobile").cheapest).toMatchObject({
      steps: [{ to: "Jackson" }, { to: "Mobile" }],
      tolls: { p1: 200 },
      trackCost: 0,
    });
  });

  it("waits a turn for each build, unless there is a second crew", () => {
    const state = inTurn(["Dallas", "Chicago"]);
    const { fastest, cheapest } = plan(state, "New Orleans");
    // Through Jackson: longer and dearer, but it leaves more moves.
    expect(fastest).toMatchObject({ spaces: 6, turns: 2, trackCost: 1200 });
    expect(cheapest).toMatchObject({ spaces: 5, turns: 2, trackCost: 1000 });

    state.players[0]!.hasCrew = true;
    state.phase = { kind: "turn", buildsLeft: 2, upgraded: false, taken: {} };
    expect(plan(state, "New Orleans").fastest).toMatchObject({
      spaces: 5,
      turns: 1,
    });
  });

  it("builds ahead of the train from your own network", () => {
    const toTulsa: [CityId, CityId][] = [
      ["Houston", "Dallas"],
      ["Dallas", "Tulsa"],
    ];
    const lastLeg: [CityId, CityId] = ["Tulsa", "Springfield"];
    const own = inTurn(["Houston", "Chicago"], {
      own: [[...toTulsa, lastLeg]],
    });
    expect(cities(plan(own, "Indianapolis").fastest)).toStrictEqual([
      "Dallas",
      "Tulsa",
      "Springfield",
      "St. Louis",
      "Indianapolis",
    ]);
    expect(plan(own, "Indianapolis").fastest.turns).toBe(2);

    const rival = inTurn(["Houston", "Chicago"], {
      own: [toTulsa, [lastLeg]],
    });
    expect(plan(rival, "Indianapolis").fastest.turns).toBe(3);
  });

  it("finishes the current track first", () => {
    const state = inTurn(["Dallas", "Chicago"], {
      own: [
        [
          ["Dallas", "Houston"],
          ["Houston", "New Orleans"],
        ],
      ],
    });
    const train = state.players[0]!.trains[0]!;
    train.position = {
      at: "track",
      track: trackId("Dallas", "Houston"),
      to: "Houston",
      left: 1,
    };
    train.movesLeft = 0;
    expect(plan(state, "New Orleans").fastest).toMatchObject({
      steps: [{ from: "Houston", to: "New Orleans" }],
      spaces: 4,
      turns: 2,
    });
  });

  it("visits the pickup before the destination", () => {
    const state = inTurn(["Dallas", "Chicago"], {
      own: [
        [
          ["Dallas", "Houston"],
          ["Dallas", "Tulsa"],
        ],
      ],
    });
    const { fastest } = plan(state, "Houston", "Tulsa");
    expect(cities(fastest)).toStrictEqual(["Houston", "Dallas", "Tulsa"]);
    expect(fastest).toMatchObject({ spaces: 6, turns: 2 });
  });

  it("pays once for a new track ridden out and back", () => {
    const state = inTurn(["Dallas", "Chicago"]);
    expect(plan(state, "Houston", "Dallas").fastest).toMatchObject({
      steps: [{ to: "Houston" }, { to: "Dallas" }],
      spaces: 4,
      turns: 1,
      trackCost: 400,
    });
  });

  it("counts a land grant once for each city that gets rail", () => {
    const state = inTurn(["Dallas", "Chicago"]);
    expect(plan(state, "Houston").fastest.grants).toBe(600);
    expect(plan(state, "New Orleans").fastest.grants).toBe(900);
  });

  it("says how much cash is missing before any grant", () => {
    const state = inTurn(["Dallas", "Chicago"], { cash: [300] });
    expect(plan(state, "Houston").cheapest).toMatchObject({
      trackCost: 400,
      short: 100,
    });
  });

  it("builds where the train stands before a trip that comes back", () => {
    const state = inTurn(["Chicago", "Boston"], {
      own: [[], [["Dallas", "San Antonio"]]],
    });
    state.players[0]!.trains[0]!.position = { at: "city", city: "Dallas" };
    const { fastest } = plan(state, "San Antonio", "Memphis");
    expect(cities(fastest)).toEqual([
      "San Antonio",
      "Dallas",
      "Little Rock",
      "Memphis",
    ]);
    expect(fastest.turns).toBe(2);
  });

  it("flags a route that arrives after the last round", () => {
    const state = inTurn(["Dallas", "Chicago"], { round: 20 });
    expect(plan(state, "New Orleans").fastest.tooLate).toBe(false);
    const last = { ...state, finalRound: 20 };
    expect(plan(last, "Houston").fastest.tooLate).toBe(false);
    expect(plan(last, "New Orleans").fastest.tooLate).toBe(true);
    const spiked = { ...state, finalRound: 21 };
    expect(plan(spiked, "New Orleans").fastest.tooLate).toBe(false);
  });

  it("gives nothing outside a turn", () => {
    expect(planRoutes(newGame(), 0, ["Dallas"])).toBeNull();
  });
});

type Trial = { state: GameState; train: number; stops: CityId[] };

/** Turns from real bot games, with money no object and no end in sight. */
function trials(players: number, seed: number): Trial[] {
  const found: Trial[] = [];
  let rng = seed;
  let count = 0;
  const pick = <T>(from: readonly T[]): T => {
    const [i, next] = nextInt(rng, from.length);
    rng = next;
    return from[i]!;
  };
  const styles = ["roamer", "sprawler"] as const;
  playGame({
    seed,
    styles: Array.from({ length: players }, (_, i) => styles[i % 2]!),
    onState: (state) => {
      if (state.phase.kind !== "turn" || count++ % 23 !== 0) return;
      const all = [...boardOf(state).cities.keys()];
      const free = structuredClone(state);
      free.players[free.current]!.cash = 1_000_000;
      free.finalRound = null;
      // More than a region has, so no build can drive the spike.
      free.rules.settledCities = 99;
      const { trains } = free.players[free.current]!;
      const train = pick([...trains.keys()]);
      found.push({ state: free, train, stops: [pick(all)] });
      found.push({ state: free, train, stops: [pick(all), pick(all)] });
    },
  });
  return found;
}

/** Follows the route with real actions while everyone else passes. */
function follow({ state: start, train }: Trial, route: TripRoute) {
  let state = start;
  let turns = 1;
  let done = 0;
  const seat = start.current;
  const me = start.players[seat]!;
  const trainNow = () => state.players[seat]!.trains[train]!;
  const act = (action: Parameters<typeof must>[1]) => {
    state = must(state, action);
  };
  const tryBuilds = () => {
    for (const { track } of route.steps.slice(done)) {
      if (ownerOf(state, track) !== null) continue;
      const build = { type: "build", player: me.id, track } as const;
      if (checkAction(state, build)) return;
      act(build);
    }
  };
  for (;;) {
    tryBuilds();
    const { position, movesLeft } = trainNow();
    if (position.at === "city" && done === route.steps.length) break;
    const track: TrackId =
      position.at === "track" ? position.track : route.steps[done]!.track;
    if (movesLeft > 0 && ownerOf(state, track) !== null) {
      act({ type: "move", player: me.id, train, track });
      if (position.at === "city") done++;
      continue;
    }
    do act({ type: "endTurn", player: state.players[state.current]!.id });
    while (state.current !== seat);
    turns++;
    expect(turns).toBeLessThan(50);
  }
  const after = state.players[seat]!;
  return {
    turns,
    tolls: after.ledger.tollsPaid - me.ledger.tollsPaid,
    trackCost: after.ledger.track - me.ledger.track,
    grants: after.ledger.grants - me.ledger.grants,
  };
}

/** Cheapest way to one city, by trying every track until nothing improves. */
function leastCost({ state, train, stops }: Trial): number {
  const board = boardOf(state);
  const me = state.players[state.current]!;
  const { position } = me.trains[train]!;
  const start = position.at === "city" ? position.city : position.to;
  const costs = new Map([[start, 0]]);
  for (let changed = true; changed;) {
    changed = false;
    for (const track of board.tracks.values()) {
      const owner = ownerOf(state, track.id);
      const price =
        owner === null
          ? trackCost(state.rules, track)
          : owner === me.id
            ? 0
            : state.rules.toll;
      for (const from of [track.from, track.to]) {
        const to = otherEnd(track, from);
        const cost = (costs.get(from) ?? Infinity) + price;
        if (cost < (costs.get(to) ?? Infinity)) {
          costs.set(to, cost);
          changed = true;
        }
      }
    }
  }
  return costs.get(stops[0]!)!;
}

describe.each([2, 4, 6])("routes in %i-player games", (players) => {
  const all = [11, 12].flatMap((seed) => trials(players, seed));

  it("take the turns and money they promise", () => {
    expect(all.length).toBeGreaterThan(20);
    for (const trial of all) {
      const choices = planRoutes(trial.state, trial.train, trial.stops)!;
      for (const route of [choices.fastest, choices.cheapest]) {
        const tolls = Object.values(route.tolls).reduce((a, b) => a + b, 0);
        const { turns, trackCost: track, grants } = route;
        expect(follow(trial, route)).toStrictEqual({
          turns,
          tolls,
          trackCost: track,
          grants,
        });
      }
    }
  }, 30_000);

  it("never beat each other at their own game", () => {
    for (const trial of all) {
      const { fastest, cheapest } = planRoutes(
        trial.state,
        trial.train,
        trial.stops,
      )!;
      expect(fastest.turns).toBeLessThanOrEqual(cheapest.turns);
      expect(costOf(cheapest)).toBeLessThanOrEqual(costOf(fastest));
    }
  });

  it("find the least a trip to one city can cost", () => {
    for (const trial of all.filter(({ stops }) => stops.length === 1)) {
      const choices = planRoutes(trial.state, trial.train, trial.stops)!;
      expect(costOf(choices.cheapest)).toBe(leastCost(trial));
    }
  });
});
