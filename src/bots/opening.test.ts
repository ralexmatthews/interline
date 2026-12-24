import { describe, expect, it } from "vitest";
import {
  boardOf,
  createGame,
  legalActions,
  type GameState,
} from "../engine/index.ts";
import { inTurn, must, withOrder } from "../engine/testUtils.ts";
import { decide, newMemories } from "./decide.ts";
import { pickHome, pickStarter } from "./opening.ts";
import { STYLES, type BotStyle } from "./styles.ts";

const styles = Object.keys(STYLES) as BotStyle[];
const seeds = (n: number) => Array.from({ length: n }, (_, i) => i);

const fresh = (players: number, seed: number, bot: BotStyle = "roamer") =>
  createGame({
    seed,
    players: seeds(players).map((i) => ({ name: `P${i}`, bot })),
  });

/** How many of 40 games start in a region with a specialty, or without. */
function homes(style: BotStyle, specialty: boolean): number {
  return seeds(40).filter((seed) => {
    const state = fresh(4, seed);
    const { cities, specialties } = boardOf(state);
    const [home] = pickHome(state, style, seed);
    const own = specialties.get(cities.get(home)!.region);
    return (own !== null) === specialty;
  }).length;
}

/** Every city wants one load of something it cannot get nearby. */
function quiet(state: GameState): GameState {
  for (const { id, makes } of boardOf(state).cities.values())
    state.orders[id] = {
      cargo: makes === "oil" ? "ore" : "oil",
      loads: 1,
      since: 1,
    };
  return state;
}

describe("pickHome", () => {
  it("starts a specialist in a region with a specialty", () => {
    expect(homes("specialist", true)).toBe(40);
  });

  it("draws a homebody to a region without one", () => {
    expect(homes("homebody", false)).toBeGreaterThan(homes("roamer", false));
  });

  it("likes a big order nearby for what the city makes", () => {
    const state = quiet(fresh(2, 1));
    const wanting = withOrder(state, "Oklahoma City", "grain", 3);
    const { cities } = boardOf(state);
    const picks = (from: GameState) =>
      seeds(400).filter(
        (seed) =>
          cities.get(pickHome(from, "roamer", seed)[0])!.makes === "grain",
      ).length;
    expect(picks(wanting)).toBeGreaterThan(picks(state));
  });

  it("leans away from the homes of rivals", () => {
    const beside = (rival: string) => {
      const state = quiet(fresh(6, 1));
      state.players[0]!.home = rival;
      state.current = 1;
      return seeds(200).map((seed) => pickHome(state, "roamer", seed)[0]);
    };
    const count = (picks: string[], home: string) =>
      picks.filter((city) => city === home).length;
    const farOff = beside("Seattle");
    expect(count(beside("Dallas"), "Kansas City")).toBeLessThan(
      count(farOff, "Kansas City"),
    );
    // A lean, not a rule: luck still leads to different homes.
    expect(new Set(farOff).size).toBeGreaterThan(1);
  });

  it("ignores an order more than 8 spaces away", () => {
    // Kansas City is the only capital making logs: 8 spaces from Charlotte, and
    // 11 from Tampa.
    const picks = (wanting: string, loads: number) => {
      const state = withOrder(quiet(fresh(3, 1)), wanting, "logs", loads);
      return seeds(400).map((seed) => pickHome(state, "roamer", seed)[0]);
    };
    expect(picks("Tampa", 3)).toStrictEqual(picks("Tampa", 1));

    const kansasCity = (loads: number) =>
      picks("Charlotte", loads).filter((city) => city === "Kansas City");
    expect(kansasCity(3).length).toBeGreaterThan(kansasCity(1).length);
  });
});

describe("pickStarter", () => {
  /** Chicago makes grain, Milwaukee too, Grand Rapids oil. */
  const chicago = () => {
    const state = quiet(inTurn(["Chicago", "Dallas"]));
    state.phase = { kind: "starterTrack", pick: 0 };
    return state;
  };
  const picks = (state: GameState, city: string) => {
    const { tracks } = boardOf(state);
    return seeds(200).filter((seed) => {
      const { from, to } = tracks.get(pickStarter(state, seed)[0])!;
      return from === city || to === city;
    }).length;
  };

  it("likes a city whose order the network can fill", () => {
    const state = chicago();
    const wanting = withOrder(state, "Milwaukee", "grain", 3);
    expect(picks(wanting, "Milwaukee")).toBeGreaterThan(
      picks(state, "Milwaukee"),
    );
  });

  it("likes a city that can fill the network's order", () => {
    const state = chicago();
    const wanting = withOrder(state, "Chicago", "oil", 3);
    expect(picks(wanting, "Grand Rapids")).toBeGreaterThan(
      picks(state, "Grand Rapids"),
    );
  });

  it.each(
    styles.flatMap((style) =>
      [2, 3, 4, 5, 6].map((players) => ({ style, players })),
    ),
  )("is legal for a $style with $players players", ({ style, players }) => {
    let state = fresh(players, players, style);
    const memories = newMemories(players, players);
    while (state.phase.kind !== "turn") {
      const seat = state.current;
      const { action, memory } = decide(state, memories[seat]!);
      expect(legalActions(state)).toContainEqual(action);
      state = must(state, action);
      memories[seat] = memory;
    }
  });
});
