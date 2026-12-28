import { describe, expect, it } from "vitest";
import { CITIES, distance } from "../data/highwayMap.ts";
import {
  createGame,
  DEFAULT_RULES,
  highwayPrice,
  usualPay,
  waysBetween,
  type GameState,
} from "./index.ts";
import { driveOn, inTurn, must, newGame, refusal, step } from "./testUtils.ts";

const MIAMI_KEY_WEST = waysBetween("Miami", "Key West")[0]!.path;
const toKeyWest = { from: "Miami", to: "Key West", pay: 3000 };

describe("setting up", () => {
  it("gives every city a job to another city, for about what it is worth", () => {
    const { jobs, rules } = inTurn(["Denver", "Miami"]);
    for (const [city, { from, to, pay }] of Object.entries(jobs)) {
      expect(from).toBe(city);
      expect(to).not.toBe(city);
      const usual = usualPay(rules, distance(from, to));
      expect(Math.abs(pay - usual)).toBeLessThanOrEqual(usual * 0.2 + 50);
      expect(pay % 100).toBe(0);
    }
    expect(
      new Set(Object.values(jobs).map((job) => job.to)).size,
    ).toBeGreaterThan(40);
  });

  it("deals the jobs only once everyone has picked a city", () => {
    const pick = (player: string) =>
      ({ type: "chooseStart", player, city: "Denver" }) as const;
    const one = must(newGame(2), pick("p0"));
    expect(one.jobs).toEqual({});
    const jobs = Object.keys(must(one, pick("p1")).jobs);
    expect(jobs).toHaveLength(CITIES.length);
  });

  it.each([1, 7])("does not work with %i players", (players) => {
    expect(() => newGame(players)).toThrow(RangeError);
  });

  it("lets players start in the same city, then begins day 1", () => {
    let state = newGame(2);
    expect(state).toMatchObject({ day: 0, current: 0 });
    state = must(state, { type: "chooseStart", player: "p0", city: "Denver" });
    expect(state).toMatchObject({ day: 0, current: 1 });
    state = must(state, { type: "chooseStart", player: "p1", city: "Denver" });
    expect(state).toMatchObject({
      day: 1,
      current: 0,
      phase: { kind: "turn", left: 8, bought: false },
    });
  });

  it("draws who goes first from the seed", () => {
    const players = ["Ann", "Bo", "Cy"].map((name) => ({ name, bot: null }));
    const times = [0, 0, 0];
    for (let seed = 0; seed < 300; seed++) {
      const { first, current } = createGame({ seed, players });
      expect(current).toBe(first);
      times[first!]!++;
    }
    for (const each of times) expect(each).toBeGreaterThan(70);
  });

  it("goes around from whoever goes first, and begins each day there", () => {
    let state = newGame(3, 1, {}, 1);
    const order: string[] = [];
    const act = (type: "chooseStart" | "endDay") => {
      const player = state.players[state.current]!.id;
      order.push(`${state.day} ${player}`);
      state = must(
        state,
        type === "endDay"
          ? { type, player, highway: "I-25" }
          : { type, player, city: "Denver" },
      );
    };
    for (let i = 0; i < 3; i++) act("chooseStart");
    for (let i = 0; i < 4; i++) act("endDay");
    expect(order).toEqual([
      "0 p1",
      "0 p2",
      "0 p0",
      "1 p1",
      "1 p2",
      "1 p0",
      "2 p1",
    ]);
  });

  it("goes on with a game from before, where seat 0 always went first", () => {
    const { first: _, ...before } = inTurn(["Denver", "Denver"]);
    const end = (state: GameState, player: string) =>
      must(state, { type: "endDay", player, highway: "I-25" });
    const one = end(before, "p0");
    expect(one).toMatchObject({ day: 1, current: 1 });
    expect(end(one, "p1")).toMatchObject({ day: 2, current: 0 });
  });

  it("refuses a start at a junction", () => {
    const action = {
      type: "chooseStart",
      player: "p0",
      city: "Shelby",
    } as const;
    expect(refusal(newGame(), action)).toBe("invalid-target");
  });
});

describe("prices", () => {
  it("go up with the highways met", () => {
    const price = (id: string) => highwayPrice(DEFAULT_RULES, id);
    expect(["US-83", "I-79", "I-70", "I-80"].map(price)).toEqual([
      4400, 7200, 17_700, 21_200,
    ]);
  });

  it("pay more per dot for longer jobs", () => {
    const pay = (dots: number) => usualPay(DEFAULT_RULES, dots);
    expect([1, 10, 11, 20, 30, 40, 58].map(pay)).toEqual([
      1000, 10_000, 11_100, 21_000, 33_000, 46_000, 72_000,
    ]);
  });
});

describe("driving", () => {
  it("goes one dot at a time, until the day's dots are gone", () => {
    const { path } = waysBetween("Denver", "Kansas City")[0]!;
    const state = driveOn(inTurn(["Denver", "Miami"]), path.slice(0, 8));
    expect(state.players[0]!.at).toBe(path[7]);
    expect(state.phase).toMatchObject({ left: 0 });
    const more = { type: "drive", player: "p0", to: path[8]! } as const;
    expect(refusal(state, more)).toBe("not-allowed");
  });

  it("only goes to the next stop on a road", () => {
    const state = inTurn(["Denver", "Miami"]);
    const far = { type: "drive", player: "p0", to: "Cheyenne" } as const;
    expect(refusal(state, far)).toBe("invalid-target");
  });

  it("may turn around", () => {
    const [first] = waysBetween("Denver", "Cheyenne")[0]!.path;
    const state = driveOn(inTurn(["Denver", "Miami"]), [first!, "Denver"]);
    expect(state.phase).toMatchObject({ left: 6 });
  });
});

describe("jobs", () => {
  it("are taken by the first truck there, and the city gets a new one", () => {
    const before = inTurn(["Denver", "Denver"]);
    const job = before.jobs.Denver!;
    const { state, events } = step(before, { type: "pickUp", player: "p0" });
    expect(state.players[0]!.job).toEqual(job);
    expect(state.jobs.Denver!.from).toBe("Denver");
    expect(state.jobs.Denver).not.toEqual(job);
    expect(events).toEqual([{ kind: "pickedUp", player: "p0", job }]);
  });

  it("are one at a time, and only in cities", () => {
    const pickUp = { type: "pickUp", player: "p0" } as const;
    const once = must(inTurn(["Denver", "Miami"]), pickUp);
    expect(refusal(once, pickUp)).toBe("not-allowed");
    expect(refusal(inTurn(["Shelby", "Miami"]), pickUp)).toBe("not-allowed");
  });

  it("pay on arrival, and the day goes on", () => {
    const start = inTurn(["Miami", "Denver"], {
      players: [{ job: toKeyWest }],
    });
    const almost = driveOn(start, MIAMI_KEY_WEST.slice(0, -1));
    const { state, events } = step(almost, {
      type: "drive",
      player: "p0",
      to: "Key West",
    });
    expect(state.players[0]).toMatchObject({
      cash: 53_000,
      job: null,
      delivered: 1,
    });
    expect(state.phase).toMatchObject({ left: 5, bought: false });
    expect(events).toEqual([
      { kind: "delivered", player: "p0", job: toKeyWest },
    ]);
    expect(
      must(state, { type: "pickUp", player: "p0" }).players[0]!.job,
    ).not.toBeNull();
  });
});

describe("nights", () => {
  const sleep = (highway: string) =>
    ({ type: "endDay", player: "p0", highway }) as const;
  /** On I-70 only. */
  const onI70 = waysBetween("Denver", "Grand Junction")[0]!.path[2]!;

  it("cost the same, paid to the owner or the bank", () => {
    const unowned = step(inTurn([onI70, "Miami"]), sleep("I-70"));
    expect(unowned.state.players.map((p) => p.cash)).toEqual([47_000, 50_000]);
    expect(unowned.events[0]).toMatchObject({ to: null, paid: 3000 });
    const game = { owners: { "I-70": "p1" } };
    const owned = step(inTurn([onI70, "Miami"], { game }), sleep("I-70"));
    expect(owned.state.players.map((p) => p.cash)).toEqual([47_000, 53_000]);
    expect(owned.events[0]).toMatchObject({ to: "p1", paid: 3000 });
  });

  it("are free on your own highway, even where others meet it", () => {
    const game = { owners: { "I-25": "p0", "I-70": "p1" } };
    const state = inTurn(["Denver", "Miami"], { game });
    const { events } = step(state, sleep("I-25"));
    expect(events[0]).toMatchObject({ to: "p0", paid: 0 });
    expect(refusal(state, sleep("I-70"))).toBe("not-allowed");
  });

  it("let you pick who to pay where highways meet", () => {
    const game = { owners: { "I-70": "p1" } };
    const state = inTurn(["Denver", "Miami"], { game });
    expect(must(state, sleep("I-70")).players[1]!.cash).toBe(53_000);
    expect(must(state, sleep("I-25")).players[1]!.cash).toBe(50_000);
    expect(refusal(state, sleep("I-80"))).toBe("invalid-target");
  });

  it("take what a player has left, and never more", () => {
    const state = inTurn([onI70, "Miami"], {
      game: { owners: { "I-70": "p1" } },
      players: [{ cash: 1200 }],
    });
    expect(must(state, sleep("I-70")).players.map((p) => p.cash)).toEqual([
      0, 51_200,
    ]);
  });

  it("end the turn, and the day after the last player", () => {
    const next = must(inTurn([onI70, "Miami"]), sleep("I-70"));
    expect(next).toMatchObject({ day: 1, current: 1 });
    const dawn = must(next, { type: "endDay", player: "p1", highway: "I-95" });
    expect(dawn).toMatchObject({ day: 2, current: 0, phase: { left: 8 } });
  });
});
