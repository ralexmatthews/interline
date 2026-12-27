import { describe, expect, it } from "vitest";
import { spotAt } from "../data/highwayMap.ts";
import { waysBetween } from "../engine/index.ts";
import { inTurn } from "../engine/testUtils.ts";
import {
  cutAfter,
  endOf,
  isRoute,
  plannedNights,
  stepsToday,
  totalsOf,
  withBuy,
  withLeg,
  withoutBuy,
  withoutLastLeg,
  withSleep,
  type Plan,
} from "./plan.ts";

const path = (from: string, to: string) => waysBetween(from, to)[0]!.path;
const toKansasCity = path("Denver", "Kansas City");
const toStLouis = path("Kansas City", "St. Louis");
const plan = withLeg(withLeg([], toKansasCity), toStLouis);
const spots = (route: Plan) => route.map(({ spot }) => spot);
const game = inTurn(["Denver", "Miami"]);

describe("a route sent by a phone", () => {
  it("goes from dot to dot, and buys only what is there", () => {
    expect(isRoute("Denver", plan)).toBe(true);
    expect(isRoute("Denver", [])).toBe(true);
    expect(isRoute("Denver", withBuy(plan, 3, "I-70"))).toBe(true);
    expect(isRoute("Denver", withBuy(plan, 3, "I-95"))).toBe(false);
    expect(isRoute("Miami", plan)).toBe(false);
    expect(isRoute("Denver", plan.toSpliced(4, 1))).toBe(false);
    expect(isRoute("Denver", [{ spot: "nowhere" }])).toBe(false);
  });
});

describe("planning to buy", () => {
  it("makes a night of it, which is free from then on", () => {
    const buying = withBuy(plan, 3, "I-70");
    const nights = plannedNights(game, buying);
    expect(nights[0]).toMatchObject({ index: 3, buy: "I-70" });
    expect(nights.map(({ nights: [way] }) => way!.price)).toEqual(
      nights.map(() => 0),
    );
    expect(totalsOf(game, buying).cost).toBe(0);
    expect(withBuy(buying, 3, "I-70")[3]).toEqual(plan[3]);
    expect(withoutBuy(buying, "I-70")).toEqual(plan);
    expect(withoutBuy(buying, "I-80")).toBe(buying);
  });
});

describe("drawing a route", () => {
  it("starts at the truck and goes on from its own end", () => {
    expect(endOf(game, [])).toBe("Denver");
    expect(endOf(game, plan)).toBe("St. Louis");
    expect(spots(plan)).toEqual([...toKansasCity, ...toStLouis]);
  });

  it("undoes one leg at a time", () => {
    const once = withoutLastLeg(plan);
    expect(spots(once)).toEqual(toKansasCity);
    expect(withoutLastLeg(once)).toEqual([]);
    expect(withoutLastLeg([])).toEqual([]);
  });

  it("can end early, and then undo to the leg before", () => {
    const cut = cutAfter(plan, toKansasCity.length + 1);
    expect(cut).toHaveLength(toKansasCity.length + 2);
    expect(spots(withoutLastLeg(cut))).toEqual(toKansasCity);
  });
});

describe("nights", () => {
  it("fall where the day's dots run out", () => {
    expect(toKansasCity).toHaveLength(12);
    expect(plannedNights(game, plan).map(({ index }) => index)).toEqual([
      7, 15,
    ]);
    expect(stepsToday(game, plan)).toBe(8);
  });

  it("move when the player plans to stop, and move back", () => {
    const sleepy = withSleep(plan, 4);
    expect(plannedNights(game, sleepy).map(({ index }) => index)).toEqual([
      4, 12,
    ]);
    expect(stepsToday(game, sleepy)).toBe(5);
    expect(withSleep(sleepy, 4)).toEqual(plan);
  });

  it("start tomorrow once today's dots are used", () => {
    const tired = inTurn(["Denver", "Miami"], { phase: { left: 0 } });
    expect(stepsToday(tired, plan)).toBe(0);
    expect(plannedNights(tired, plan)[0]!.index).toBe(7);
    expect(totalsOf(tired, plan).arrives).toBe(4);
  });

  it("are counted, with what they cost and when it ends", () => {
    expect(totalsOf(game, plan)).toEqual({
      dots: 17,
      arrives: 3,
      nights: 2,
      free: 0,
      cost: 6000,
    });
    expect(spotAt(plan[7]!.spot).highways).toEqual(["I-70"]);
    const mine = { ...game, owners: { "I-70": "p0" } };
    expect(totalsOf(mine, plan)).toMatchObject({ free: 2, cost: 0 });
  });

  it("do not count the last stop, even if the dots run out there", () => {
    const eight = cutAfter(plan, 7);
    expect(totalsOf(game, eight)).toMatchObject({ arrives: 1, nights: 0 });
    expect(stepsToday(game, eight)).toBe(8);
  });
});
