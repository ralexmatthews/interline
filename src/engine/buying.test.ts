import { describe, expect, it } from "vitest";
import {
  highwaysOf,
  legalActions,
  scoreOf,
  waysBetween,
  winnersOf,
} from "./index.ts";
import { driveOn, inTurn, must, refusal, soldOut, step } from "./testUtils.ts";

const buy = (highway: string) =>
  ({ type: "buyHighway", player: "p0", highway }) as const;
const rich = { cash: 200_000 };

describe("buying", () => {
  it("takes any unsold highway, wherever the truck is", () => {
    const state = inTurn(["Miami", "Denver"], { phase: { buys: 1 } });
    const { state: after, events } = step(state, buy("US-83"));
    expect(after.owners).toEqual({ "US-83": "p0" });
    expect(after.players[0]!.cash).toBe(40_000);
    expect(events).toEqual([
      { kind: "boughtHighway", player: "p0", highway: "US-83", price: 10_000 },
    ]);
  });

  it("needs a delivery, and is one thing for each", () => {
    expect(refusal(inTurn(["Miami", "Denver"]), buy("US-83"))).toBe(
      "not-allowed",
    );
    const state = inTurn(["Miami", "Denver"], {
      phase: { buys: 1 },
      players: [rich],
    });
    const after = must(state, buy("US-83"));
    expect(refusal(after, buy("I-17"))).toBe("not-allowed");
    const upgrade = {
      type: "buyUpgrade",
      player: "p0",
      upgrade: "radar",
    } as const;
    expect(refusal(after, upgrade)).toBe("not-allowed");
  });

  it("refuses sold highways and empty pockets", () => {
    const state = inTurn(["Miami", "Denver"], {
      phase: { buys: 1 },
      game: { owners: { "I-70": "p1" } },
      players: [{ cash: 9999 }],
    });
    expect(refusal(state, buy("I-70"))).toBe("invalid-target");
    expect(refusal(state, buy("US-83"))).toBe("cannot-afford");
    expect(refusal(state, buy("I-99"))).toBe("invalid-target");
  });

  it("lapses at the end of the day", () => {
    let state = inTurn(["Miami", "Denver"], { phase: { buys: 1 } });
    state = must(state, { type: "endDay", player: "p0", highway: "I-95" });
    state = must(state, { type: "endDay", player: "p1", highway: "I-70" });
    expect(state.phase).toMatchObject({ buys: 0 });
  });

  it("adds an upgrade's dots from the next day, in either order", () => {
    for (const [first, second, range] of [
      ["sleeper", "radar", 12],
      ["radar", "sleeper", 11],
    ] as const) {
      let state = inTurn(["Miami", "Denver"], {
        phase: { buys: 2 },
        players: [rich],
      });
      state = must(state, { type: "buyUpgrade", player: "p0", upgrade: first });
      expect(state.phase).toMatchObject({ left: 8 });
      const nextDay = (now: typeof state) => {
        const slept = must(now, {
          type: "endDay",
          player: "p0",
          highway: "I-95",
        });
        return must(slept, { type: "endDay", player: "p1", highway: "I-70" });
      };
      expect(nextDay(state).phase).toMatchObject({ left: range });
      const again = {
        type: "buyUpgrade",
        player: "p0",
        upgrade: first,
      } as const;
      expect(refusal(state, again)).toBe("not-allowed");
      state = must(state, {
        type: "buyUpgrade",
        player: "p0",
        upgrade: second,
      });
      expect(nextDay(state).phase).toMatchObject({ left: 15 });
    }
  });

  it("says when the last highway is sold", () => {
    const owners = soldOut();
    delete owners["US-83"];
    const state = inTurn(["Miami", "Denver"], {
      phase: { buys: 1 },
      game: { owners },
    });
    const kinds = step(state, buy("US-83")).events.map((event) => event.kind);
    expect(kinds).toEqual(["boughtHighway", "soldOut"]);
  });
});

describe("the cannonball run", () => {
  const start = { type: "startRun", player: "p0" } as const;
  const sold = { owners: soldOut() };

  it("starts in either city, once everything is sold, with no job", () => {
    const go = (at: string, change = {}) =>
      refusal(inTurn([at, "Denver"], { game: sold, ...change }), start);
    expect(go("Los Angeles")).toBeUndefined();
    expect(go("New York")).toBeUndefined();
    expect(go("Chicago")).toBe("not-allowed");
    expect(refusal(inTurn(["New York", "Denver"]), start)).toBe("not-allowed");
    const job = { from: "Miami", to: "Boston", pay: 1 };
    expect(go("New York", { players: [{ job }] })).toBe("not-allowed");
    const started = must(inTurn(["New York", "Denver"], { game: sold }), start);
    expect(started.players[0]!.runTo).toBe("Los Angeles");
    expect(refusal(started, start)).toBe("not-allowed");
    expect(refusal(started, { type: "pickUp", player: "p0" })).toBe(
      "not-allowed",
    );
  });

  /** One dot from New York. */
  const near = waysBetween("New York", "Philadelphia")[0]!.path[0]!;

  it("pays the first to finish, and ends when the day does", () => {
    let state = inTurn([near, near, "Denver"], {
      game: sold,
      players: [{ runTo: "New York" }, { runTo: "New York" }],
    });
    const { state: done, events } = step(state, {
      type: "drive",
      player: "p0",
      to: "New York",
    });
    expect(events).toEqual([
      { kind: "runFinished", player: "p0", prize: 75_000 },
    ]);
    expect(done.players[0]).toMatchObject({ cash: 125_000, runTo: null });
    state = must(done, { type: "endDay", player: "p0", highway: "I-95" });
    expect(state.phase.kind).toBe("turn");
    state = driveOn(state, ["New York"]);
    expect(state.players[1]!.ledger.prize).toBe(0);
    expect(state.finishedBy).toBe("p0");
    expect(refusal(state, { type: "startRun", player: "p1" })).toBe(
      "not-allowed",
    );
    state = must(state, { type: "endDay", player: "p1", highway: "I-95" });
    state = must(state, { type: "endDay", player: "p2", highway: "I-70" });
    expect(state.phase).toEqual({ kind: "gameOver", winners: ["p1"] });
    expect(legalActions(state)).toEqual([]);
  });
});

describe("the final score", () => {
  it("is cash plus a flat amount for each highway", () => {
    const state = inTurn(["Miami", "Denver"], {
      game: { owners: { "I-80": "p0", "US-83": "p0", "I-70": "p1" } },
      players: [{ cash: 1000 }, { cash: 21_000 }],
    });
    expect(highwaysOf(state, "p0")).toEqual(["I-80", "US-83"]);
    expect(scoreOf(state, "p0")).toBe(41_000);
    expect(scoreOf(state, "p1")).toBe(41_000);
    expect(winnersOf(state)).toEqual(["p0"]);
  });

  it("breaks ties by highways, then jobs, then shares the win", () => {
    const tied = (delivered: number[]) =>
      winnersOf(
        inTurn(["Miami", "Denver"], {
          players: delivered.map((n) => ({ delivered: n })),
        }),
      );
    expect(tied([1, 2])).toEqual(["p1"]);
    expect(tied([2, 2])).toEqual(["p0", "p1"]);
  });
});
