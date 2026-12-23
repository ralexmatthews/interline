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
    state.orders[id] = { cargo: makes === "oil" ? "coal" : "oil", loads: 1 };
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

  it("ignores an order more than 8 spaces away", () => {
    // Of the cities making logs, Jacksonville is 3 spaces from Miami, Nashville
    // 8 and Memphis 9.
    const picks = (rivals: string[], loads: number) => {
      const state = withOrder(quiet(fresh(3, 1)), "Miami", "logs", loads);
      rivals.forEach((home, i) => (state.players[i + 1]!.home = home));
      return seeds(400).map((seed) => pickHome(state, "roamer", seed)[0]);
    };
    const taken = ["Jacksonville", "Nashville"];
    expect(picks(taken, 3)).toStrictEqual(picks(taken, 1));

    const nashville = (loads: number) =>
      picks(["Jacksonville", "Louisville"], loads).filter(
        (city) => city === "Nashville",
      );
    expect(nashville(3).length).toBeGreaterThan(nashville(1).length);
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
