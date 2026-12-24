import { describe, expect, it } from "vitest";
import type { RegionId } from "../data/railMap.ts";
import {
  boardOf,
  connectedRegions,
  type GameState,
  type PlayerId,
} from "../engine/index.ts";
import { inTurn } from "../engine/testUtils.ts";
import { rewardWorth } from "./regions.ts";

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

describe("rewardWorth", () => {
  /** Five players, so both ore regions are in play. Four turns left. */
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
