import { describe, expect, it } from "vitest";
import { boardFor } from "../data/railMap.ts";
import { DEFAULT_RULES } from "./rules.ts";
import { createGame, type PlayerSetup } from "./setup.ts";

const seats = (count: number): PlayerSetup[] =>
  Array.from({ length: count }, (_, i) => ({ name: `P${i}`, bot: null }));

describe.each([2, 3, 4, 5, 6])("createGame for %i players", (count) => {
  const state = createGame({ seed: 5, players: seats(count) });

  it("starts with player 0 choosing a home", () => {
    expect(state.phase).toEqual({ kind: "chooseHome" });
    expect(state.round).toBe(0);
    expect(state.current).toBe(0);
    expect(state.players.map((p) => p.id)).toEqual(
      Array.from({ length: count }, (_, i) => `p${i}`),
    );
    for (const player of state.players) {
      expect(player.cash).toBe(2000);
      expect(player.trains).toEqual([]);
    }
  });

  it("deals 3 tickets in every city with unique ids", () => {
    const { regions, cities } = boardFor(count);
    expect(Object.keys(state.offers)).toEqual(regions);
    const origins = regions.flatMap((r) => state.offers[r]!.map((t) => t.from));
    for (const city of cities.keys())
      expect(origins.filter((from) => from === city)).toHaveLength(3);
    const ids = regions.flatMap((r) => state.offers[r]!.map((t) => t.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id < state.nextTicketId)).toBe(true);
  });

  it("files every offer under the region it starts in", () => {
    const { regions, cities } = boardFor(count);
    for (const region of regions)
      for (const { from } of state.offers[region]!)
        expect(cities.get(from)!.region).toBe(region);
  });

  it("gives every city one order, never for what it makes", () => {
    const { cities } = boardFor(count);
    expect(Object.keys(state.orders)).toEqual([...cities.keys()]);
    for (const city of cities.values()) {
      const { cargo, loads } = state.orders[city.id]!;
      expect(cargo).not.toBe(city.makes);
      expect([1, 2, 3]).toContain(loads);
    }
  });

  it("is plain JSON", () => {
    expect(JSON.parse(JSON.stringify(state))).toStrictEqual(state);
  });
});

describe("createGame", () => {
  it("is decided by the seed", () => {
    const game = (seed: number) => createGame({ seed, players: seats(2) });
    expect(game(5)).toEqual(game(5));
    expect(game(5).offers).not.toEqual(game(6).offers);
    expect(game(5).orders).not.toEqual(game(6).orders);
  });

  it("overrides only the rules given", () => {
    const state = createGame({
      seed: 1,
      players: seats(2),
      rules: { toll: 250 },
    });
    expect(state.rules).toEqual({ ...DEFAULT_RULES, toll: 250 });
  });

  it("does not share rule lists with the defaults", () => {
    const { rules } = createGame({ seed: 1, players: seats(2) });
    expect(rules.speeds).not.toBe(DEFAULT_RULES.speeds);
    expect(rules.speedCosts).not.toBe(DEFAULT_RULES.speedCosts);
  });

  it.each([0.123456789, Math.PI / 4, NaN, Infinity, 2 ** 53])(
    "refuses the seed %s",
    (seed) => {
      expect(() => createGame({ seed, players: seats(2) })).toThrow(RangeError);
    },
  );

  it("keeps the default for an undefined override", () => {
    const state = createGame({
      seed: 1,
      players: seats(2),
      rules: { toll: undefined, speeds: undefined, landGrant: 0 },
    });
    expect(state.rules).toStrictEqual({ ...DEFAULT_RULES, landGrant: 0 });
  });

  it.each([1, 7])("refuses %i players", (count) => {
    expect(() => createGame({ seed: 1, players: seats(count) })).toThrow(
      RangeError,
    );
  });
});
