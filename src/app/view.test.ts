import { describe, expect, it } from "vitest";
import {
  CITIES,
  distance,
  HIGHWAYS,
  highwayAt,
  spotAt,
} from "../data/highwayMap.ts";
import { inTurn, newGame, step } from "../engine/testUtils.ts";
import { floatsFor, forSale, middleOf, openJobs, viewerOf } from "./view.ts";

const game = inTurn(["Denver", "Miami"]);

describe("jobs", () => {
  it("lists every city, nearest first", () => {
    const jobs = openJobs(game, "near");
    expect(jobs).toHaveLength(CITIES.length);
    expect(jobs[0]).toMatchObject({ city: "Denver", away: 0 });
    const away = jobs.map((job) => job.away);
    expect(away).toEqual(away.toSorted((a, b) => a - b));
    for (const { city, job, dots } of jobs)
      expect(dots).toBe(distance(city, job.to));
  });

  it("can go by pay, also before anyone is on the road", () => {
    const pays = openJobs(game, "pay").map(({ job }) => job.pay);
    expect(pays).toEqual(pays.toSorted((a, b) => b - a));
    expect(openJobs(newGame(), "pay")).toEqual([]);
  });
});

describe("highways for sale", () => {
  it("leaves out the sold ones and starts with the dearest", () => {
    const sales = forSale({ ...game, owners: { "I-80": "p1" } }, "price");
    expect(sales).toHaveLength(HIGHWAYS.size - 1);
    expect(sales.map(({ highway }) => highway)).not.toContain("I-80");
    const prices = sales.map(({ price }) => price);
    expect(prices).toEqual(prices.toSorted((a, b) => b - a));
    const near = forSale(game, "near").map(({ away }) => away);
    expect(near).toEqual(near.toSorted((a, b) => a - b));
    expect(near.filter((away) => away === 0)).toHaveLength(
      spotAt("Denver").highways.length,
    );
  });

  it("have a middle that is on them", () => {
    for (const id of HIGHWAYS.keys())
      expect(highwayAt(id).pieces.flat()).toContain(middleOf(id));
  });
});

it("shows the last person who played while bots play", () => {
  const bots = [{ bot: null }, { bot: "gearhead" }, { bot: null }];
  const at = ["Denver", "Miami", "Boston"];
  const table = inTurn(at, { players: bots });
  expect(viewerOf(table)).toBe(0);
  expect(viewerOf({ ...table, current: 1 })).toBe(0);
  expect(viewerOf({ ...table, current: 2 })).toBe(2);
});

it("shows what a paid night cost, and nothing for a free one", () => {
  const sleep = (owners: Record<string, string>) => {
    const { state, events } = step(
      { ...inTurn(["Key West", "Miami"]), owners },
      { type: "endDay", player: "p0", highway: "US-1" },
    );
    return floatsFor(state, events).map(({ text }) => text);
  };
  expect(sleep({ "US-1": "p1" })).toEqual(["−$3,000 to P1"]);
  expect(sleep({})).toEqual(["−$3,000"]);
  expect(sleep({ "US-1": "p0" })).toEqual([]);
});
