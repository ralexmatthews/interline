import { describe, expect, it } from "vitest";
import type { CityId, RegionId } from "../data/railMap.ts";
import {
  boardOf,
  connectedRegions,
  type GameState,
  type PlayerId,
} from "../engine/index.ts";
import { inTurn } from "../engine/testUtils.ts";
import { homeRegions, ownCargo, rewardWorth } from "./regions.ts";

/** Gives the player every free track inside the region. */
function connect(state: GameState, player: PlayerId, region: RegionId): void {
  const { tracks, cities } = boardOf(state);
  for (const { id, from, to } of tracks.values()) {
    const inside = [from, to].every(
      (city) => cities.get(city)!.region === region,
    );
    if (inside) state.owners[id] ??= player;
  }
  expect(connectedRegions(state, player)).toContain(region);
}

const at = (home: CityId, own: [CityId, CityId][] = []) =>
  inTurn([home, "Dallas"], { own: [own] });

describe("homeRegions", () => {
  it("adds the other region holding most of the network", () => {
    const state = at("Kansas City", [
      ["Kansas City", "Omaha"],
      ["Kansas City", "Des Moines"],
      ["Kansas City", "Tulsa"],
    ]);
    expect(homeRegions(state, "p0")).toStrictEqual([
      "Heartland",
      "Texas/Oklahoma",
    ]);
  });

  it("settles a tie in board order", () => {
    // Two cities each in the Great Lakes and Texas/Oklahoma.
    const state = at("Kansas City", [
      ["Kansas City", "Tulsa"],
      ["Tulsa", "Oklahoma City"],
      ["Kansas City", "Des Moines"],
      ["Des Moines", "Chicago"],
      ["Chicago", "Milwaukee"],
    ]);
    const { regions } = boardOf(state);
    const tied = regions.filter((region) =>
      ["Great Lakes", "Texas/Oklahoma"].includes(region),
    );
    expect(homeRegions(state, "p0")).toStrictEqual(["Heartland", tied[0]]);
  });

  it("is just the home region with no track", () => {
    expect(homeRegions(at("Kansas City"), "p0")).toStrictEqual(["Heartland"]);
  });
});

describe("ownCargo", () => {
  it("is the home region's specialty", () => {
    expect(ownCargo(at("Kansas City"), "p0")).toBe("logs");
  });

  it("otherwise comes from the region with most of the network", () => {
    const state = at("Chicago", [
      ["Chicago", "St. Louis"],
      ["St. Louis", "Kansas City"],
    ]);
    expect(ownCargo(state, "p0")).toBe("logs");
  });

  it("is null when neither has a specialty", () => {
    expect(ownCargo(at("Chicago"), "p0")).toBeNull();
  });
});

describe("rewardWorth", () => {
  /** Five players, so both coal regions are in play. Four turns left. */
  function late(): GameState {
    const state = inTurn(
      ["Kansas City", "Dallas", "Chicago", "Denver", "Atlanta"],
      { round: 5 },
    );
    state.finalRound = 8;
    return state;
  }

  it("is $300 for every turn after this one", () => {
    expect(rewardWorth(late(), "p0", "Mountain")).toBe(900);
    expect(rewardWorth(late(), "p0", "Gulf")).toBe(900);
  });

  it("is nothing for a region already connected", () => {
    const state = late();
    connect(state, "p0", "Gulf");
    expect(rewardWorth(state, "p0", "Gulf")).toBe(0);
    expect(rewardWorth(state, "p1", "Gulf")).toBe(900);
  });

  it("is nothing for a specialty the player already has", () => {
    const state = late();
    connect(state, "p0", "Ohio Valley");
    expect(rewardWorth(state, "p0", "Mountain")).toBe(0);
    expect(rewardWorth(state, "p1", "Mountain")).toBe(900);
    expect(rewardWorth(state, "p0", "Gulf")).toBe(900);
  });
});
