import { describe, expect, it } from "vitest";
import { inTurn, trackId } from "../engine/testUtils.ts";
import { routesFrom, turnsLeft } from "./routes.ts";

type Pair = [string, string];

const viaStLouis: Pair[] = [
  ["Kansas City", "St. Louis"],
  ["St. Louis", "Chicago"],
];
const viaDesMoines: Pair[] = [
  ["Kansas City", "Des Moines"],
  ["Des Moines", "Chicago"],
];
const homes = ["Kansas City", "Dallas"];

describe("routesFrom", () => {
  it("rides own track for free, one space at a time", () => {
    const state = inTurn(homes, { own: [viaStLouis] });
    const routes = routesFrom(state, "p0", "Kansas City", "balanced", "normal");
    expect(routes.get("Chicago")).toStrictEqual({
      time: 5,
      value: 0,
      cash: 0,
      firstTrack: trackId("Kansas City", "St. Louis"),
    });
    expect(routes.get("Kansas City")).toStrictEqual({
      time: 0,
      value: 0,
      cash: 0,
      firstTrack: null,
    });
  });

  it("adds the toll for each rival track", () => {
    const routesWith = (toll?: number) =>
      routesFrom(
        inTurn(homes, {
          own: [[], viaStLouis],
          rules: toll === undefined ? {} : { toll },
        }),
        "p0",
        "Kansas City",
        "balanced",
        "noBuild",
      );
    expect(routesWith().get("St. Louis")).toMatchObject({ time: 2, cash: 100 });
    expect(routesWith().get("Chicago")).toMatchObject({
      time: 5,
      value: 200,
      cash: 200,
    });
    expect(routesWith(40).get("Chicago")).toMatchObject({ cash: 80 });
  });

  it.each([
    ["St. Louis", viaStLouis],
    ["Des Moines", viaDesMoines],
  ])("prefers own track via %s to an equal unbuilt route", (via, own) => {
    const state = inTurn(homes, { own: [own] });
    const routes = routesFrom(state, "p0", "Kansas City", "balanced", "normal");
    expect(routes.get("Chicago")!.firstTrack).toBe(trackId("Kansas City", via));
  });

  it("prices unbuilt track by its cost, land grant and wait", () => {
    // Round 12 of 2 players: 3 turns left.
    const state = inTurn(homes, { round: 12 });
    const cost = (mode: "normal" | "desperate") =>
      routesFrom(state, "p0", "Kansas City", "balanced", mode).get("Wichita")!;
    const normal = cost("normal");
    expect(normal.cash).toBe(400);
    expect(normal.time).toBeCloseTo(2 + 5 * 0.35);
    const lost = 1 - 0.55 * (2 / 9);
    expect(normal.value).toBeCloseTo(400 * lost - 300);
    expect(cost("desperate").value).toBeCloseTo(100 * lost - 300);

    state.players[0]!.hasCrew = true;
    expect(cost("normal").time).toBeCloseTo(2 + (5 * 0.35) / 2);
  });

  it("counts no land grant for a city that has rail", () => {
    const value = (own: Pair[]) =>
      routesFrom(
        inTurn(homes, { own: [[], own] }),
        "p0",
        "Kansas City",
        "balanced",
        "normal",
      ).get("Wichita")!.value;
    expect(value([["Wichita", "Amarillo"]]) - value([])).toBeCloseTo(300);
  });

  it("never crosses unbuilt track in noBuild", () => {
    const state = inTurn(homes, { own: [viaStLouis] });
    const routes = routesFrom(
      state,
      "p0",
      "Kansas City",
      "balanced",
      "noBuild",
    );
    expect([...routes.keys()].toSorted()).toStrictEqual([
      "Chicago",
      "Kansas City",
      "St. Louis",
    ]);
  });

  it.each(["normal", "desperate"] as const)(
    "never uses a track costing over cash + 300 in %s",
    (mode) => {
      // Every track out of Amarillo costs $400 or more.
      const reach = (cash: number) =>
        routesFrom(
          inTurn(["Amarillo", "Chicago"], { cash: [cash] }),
          "p0",
          "Amarillo",
          "balanced",
          mode,
        );
      expect([...reach(99).keys()]).toStrictEqual(["Amarillo"]);
      expect(reach(100).get("Oklahoma City")!.cash).toBe(400);
    },
  );
});

describe("turnsLeft", () => {
  const four = ["Kansas City", "Chicago", "Dallas", "Atlanta"];

  it.each([
    [1, 15],
    [13, 3],
    [15, 3],
    [19, 2],
    [20, 1],
  ])("in round %i of a 4-player game is %i", (round, turns) => {
    expect(turnsLeft(inTurn(four, { round }))).toBe(turns);
  });

  it("follows the final round once the spike is driven", () => {
    const state = inTurn(four, { round: 9 });
    state.finalRound = 10;
    expect(turnsLeft(state)).toBe(2);
    state.round = 10;
    expect(turnsLeft(state)).toBe(1);
  });

  it("uses the round cap from the rules", () => {
    const state = inTurn(four, { round: 9, rules: { roundCap: 10 } });
    expect(turnsLeft(state)).toBe(2);
  });
});
