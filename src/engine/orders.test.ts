import { describe, expect, it } from "vitest";
import type { Cargo, CityId } from "../data/railMap.ts";
import { boardOf } from "./network.ts";
import { canFill, drawOrder, loadsLeft, payFor } from "./orders.ts";
import { DEFAULT_RULES } from "./rules.ts";
import { newTrain } from "./setup.ts";
import { inTurn, withCargo, withOrder } from "./testUtils.ts";
import type { GameState, Order } from "./types.ts";

type Pair = [CityId, CityId];

const from = (hub: CityId, ...ends: CityId[]): Pair[] =>
  ends.map((end) => [hub, end]);

const HEARTLAND = from(
  "Kansas City",
  "St. Louis",
  "Omaha",
  "Des Moines",
  "Wichita",
  "Springfield",
);
const GREAT_LAKES: Pair[] = [
  ["Chicago", "Milwaukee"],
  ["Milwaukee", "Green Bay"],
  ["Milwaukee", "Grand Rapids"],
  ["Grand Rapids", "Detroit"],
  ["Chicago", "Indianapolis"],
];
const OHIO_VALLEY: Pair[] = [
  ["Pittsburgh", "Cleveland"],
  ["Pittsburgh", "Columbus"],
  ["Columbus", "Cincinnati"],
  ["Cincinnati", "Louisville"],
  ["Louisville", "Nashville"],
];
const MOUNTAIN: Pair[] = [
  ["Denver", "Cheyenne"],
  ["Denver", "Grand Junction"],
  ["Grand Junction", "Salt Lake City"],
  ["Salt Lake City", "Idaho Falls"],
  ["Idaho Falls", "Billings"],
];

describe("drawOrder", () => {
  const draws: Order[] = [];
  let rng = 1;
  for (let i = 0; i < 20_000; i++) {
    const [order, next] = drawOrder(DEFAULT_RULES, "logs", "ore", 1, rng);
    draws.push(order);
    rng = next;
  }
  const share = (is: (order: Order) => boolean) =>
    draws.filter(is).length / draws.length;

  it("never asks for what the city makes or just received", () => {
    expect(new Set(draws.map((o) => o.cargo))).toEqual(
      new Set(["grain", "oil"]),
    );
    expect(Math.abs(share((o) => o.cargo === "grain") - 0.5)).toBeLessThan(
      0.02,
    );
  });

  it("asks for 1, 2 or 3 loads at 60/30/10", () => {
    expect(Math.abs(share((o) => o.loads === 1) - 0.6)).toBeLessThan(0.02);
    expect(Math.abs(share((o) => o.loads === 2) - 0.3)).toBeLessThan(0.02);
    expect(Math.abs(share((o) => o.loads === 3) - 0.1)).toBeLessThan(0.02);
  });

  it("can ask for any of the other three at the start", () => {
    const cargos = new Set<Cargo>();
    let next = 1;
    for (let i = 0; i < 100; i++) {
      const [order, after] = drawOrder(DEFAULT_RULES, "logs", null, 1, next);
      cargos.add(order.cargo);
      next = after;
    }
    expect(cargos).toEqual(new Set(["grain", "ore", "oil"]));
  });
});

describe("payFor", () => {
  const payer = (state: GameState) => (cargo: Cargo, loads: number) =>
    payFor(state, "p0", { cargo, loads, since: 1 });

  it("pays by the size of the order", () => {
    const pay = payer(inTurn(["Kansas City", "Dallas"]));
    expect([1, 2, 3].map((loads) => pay("logs", loads))).toEqual([
      400, 1000, 2000,
    ]);
  });

  it("pays double for the cargo of a connected region", () => {
    const state = inTurn(["Kansas City", "Dallas"], { own: [HEARTLAND] });
    const pay = payer(state);
    expect(pay("logs", 1)).toBe(800);
    expect(pay("logs", 2)).toBe(2000);
    expect(pay("logs", 3)).toBe(4000);
    expect(pay("ore", 3)).toBe(2000);
    expect(payFor(state, "p1", { cargo: "logs", loads: 1, since: 1 })).toBe(
      400,
    );
  });

  it("connecting two regions with the same specialty still pays double", () => {
    const state = inTurn(
      ["Pittsburgh", "Denver", "Dallas", "Chicago", "Boston", "Seattle"],
      { own: [[...OHIO_VALLEY, ...MOUNTAIN]] },
    );
    expect(payer(state)("ore", 1)).toBe(800);
  });

  it("pays more for each round the order has waited", () => {
    const state = inTurn(["Kansas City", "Dallas"], {
      own: [HEARTLAND],
      round: 6,
      rules: { orderGrowth: 100 },
    });
    const pay = (cargo: Cargo, loads: number, since: number) =>
      payFor(state, "p0", { cargo, loads, since });
    expect(pay("ore", 1, 6)).toBe(400);
    expect(pay("ore", 1, 5)).toBe(500);
    expect(pay("ore", 3, 1)).toBe(2500);
    // Only the order's own pay is doubled.
    expect(pay("logs", 1, 1)).toBe(1300);
  });
});

describe("loadsLeft", () => {
  const start = (own: Pair[] = []) =>
    inTurn(["Kansas City", "Dallas"], { own: [own] });

  it("gives 1 load, or 2 at a capital", () => {
    const state = start();
    expect(loadsLeft(state, "St. Louis")).toBe(1);
    expect(loadsLeft(state, "Kansas City")).toBe(2);
    expect(loadsLeft(state, "Milwaukee")).toBe(1);
  });

  it("gives 2 in a connected region with no specialty", () => {
    const state = start(GREAT_LAKES);
    expect(loadsLeft(state, "Milwaukee")).toBe(2);
    expect(loadsLeft(state, "Chicago")).toBe(2);
  });

  it("gives no more in a connected specialty region", () => {
    expect(loadsLeft(start(HEARTLAND), "St. Louis")).toBe(1);
  });

  it("counts what was taken this turn", () => {
    const state = start();
    state.phase = {
      kind: "turn",
      buildsLeft: 1,
      upgraded: false,
      taken: { "Kansas City": 1, "St. Louis": 1 },
    };
    expect(loadsLeft(state, "Kansas City")).toBe(1);
    expect(loadsLeft(state, "St. Louis")).toBe(0);
  });

  it("is 0 outside a turn", () => {
    const state = start();
    state.phase = { kind: "gameOver", winners: ["p0"] };
    expect(loadsLeft(state, "Kansas City")).toBe(0);
  });
});

describe("canFill", () => {
  const train = (cargo: Cargo[]) => ({
    ...newTrain(DEFAULT_RULES, "Kansas City"),
    cargo,
  });

  it("needs every load of the cargo ordered", () => {
    const order: Order = { cargo: "ore", loads: 2, since: 1 };
    expect(canFill(train(["ore", "oil", "ore"]), order)).toBe(true);
    expect(canFill(train(["ore", "oil"]), order)).toBe(false);
  });
});

describe("test helpers", () => {
  it("withOrder and withCargo return copies", () => {
    const base = inTurn(["Kansas City", "Dallas"]);
    const before = structuredClone(base);
    const state = withCargo(withOrder(base, "Omaha", "oil", 3), 1, 0, ["ore"]);
    expect(state.orders.Omaha).toEqual({ cargo: "oil", loads: 3, since: 1 });
    expect(state.players[1]!.trains[0]!.cargo).toEqual(["ore"]);
    expect(Object.keys(state.orders)).toEqual([
      ...boardOf(state).cities.keys(),
    ]);
    expect(base).toEqual(before);
  });
});
