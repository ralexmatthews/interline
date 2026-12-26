import { describe, expect, it } from "vitest";
import { distance } from "../data/highwayMap.ts";
import { nightsOn, waysBetween, type Step } from "./index.ts";

const route = (length: number, sleeps: number[] = []): Step[] =>
  Array.from({ length }, (_, i) => ({
    spot: `s${i}`,
    ...(sleeps.includes(i) ? { sleep: true } : {}),
  }));

describe("waysBetween", () => {
  it("follows one highway in either direction", () => {
    const [there, ...rest] = waysBetween("Denver", "Kansas City");
    expect(rest).toEqual([]);
    expect(there!.highways).toEqual(["I-70"]);
    expect(there!.path.at(-1)).toBe("Kansas City");
    expect(there!.path).toHaveLength(distance("Denver", "Kansas City"));
    const [back] = waysBetween("Kansas City", "Denver");
    expect(back!.path).toEqual(
      ["Denver", ...there!.path.slice(0, -1)].toReversed(),
    );
  });

  it("gives every highway that goes there, so the player can choose", () => {
    const ways = waysBetween("Billings", "Chicago");
    expect(ways.map((way) => way.highways)).toEqual([["I-90"], ["I-94"]]);
  });

  it("names highways together when they share the whole way", () => {
    expect(waysBetween("Chicago", "Cleveland").map((w) => w.highways)).toEqual([
      ["I-80", "I-90"],
    ]);
  });

  it("finds nothing when it takes a change of roads", () => {
    expect(waysBetween("Denver", "Miami")).toEqual([]);
    expect(waysBetween("Denver", "Denver")).toEqual([]);
  });
});

describe("nightsOn", () => {
  it("puts a night wherever the day's dots run out", () => {
    expect(nightsOn(route(20), 8, 8)).toEqual([7, 15]);
    expect(nightsOn(route(16), 8, 8)).toEqual([7, 15]);
    expect(nightsOn(route(7), 8, 8)).toEqual([]);
  });

  it("uses today's dots first, then the full range", () => {
    expect(nightsOn(route(20), 3, 12)).toEqual([2, 14]);
    // The night before setting off is spent where the truck is.
    expect(nightsOn(route(20), 0, 8)).toEqual([7, 15]);
  });

  it("starts a new day after a planned stop", () => {
    expect(nightsOn(route(20, [4]), 8, 8)).toEqual([4, 12]);
    expect(nightsOn(route(20, [7]), 8, 8)).toEqual([7, 15]);
  });
});
