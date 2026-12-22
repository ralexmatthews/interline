import { describe, expect, it } from "vitest";
import type { CityId } from "../data/railMap.ts";
import { settledRegions } from "./network.ts";
import { inTurn, trackId } from "./testUtils.ts";

type Pair = [CityId, CityId];

const HEARTLAND: Pair[] = [
  ["Kansas City", "St. Louis"],
  ["Kansas City", "Omaha"],
  ["Kansas City", "Des Moines"],
];

const GULF: Pair[] = [
  ["New Orleans", "Mobile"],
  ["New Orleans", "Jackson"],
  ["Memphis", "Jackson"],
];

const board = (...own: Pair[][]) => inTurn(["Kansas City", "Dallas"], { own });

describe("settledRegions", () => {
  it("is empty at the start", () => {
    expect(settledRegions(board())).toEqual([]);
  });

  it("lists a region settled while the rest are not", () => {
    expect(settledRegions(board(HEARTLAND))).toEqual(["Heartland"]);
  });

  it("does not need the main network to reach Kansas City", () => {
    const state = board([["Kansas City", "Omaha"]], GULF);
    expect(settledRegions(state)).toEqual(["Gulf"]);
  });

  it("can include one more track", () => {
    const state = board(GULF.slice(1));
    expect(settledRegions(state)).toEqual([]);
    expect(settledRegions(state, trackId("New Orleans", "Mobile"))).toEqual([
      "Gulf",
    ]);
  });

  it("prefers more capitals to more cities", () => {
    // Heartland and Great Lakes capitals, against six Gulf cities.
    const state = board(
      [
        ["Kansas City", "Des Moines"],
        ["Des Moines", "Chicago"],
      ],
      [...GULF, ["Memphis", "Little Rock"], ["Birmingham", "Jackson"]],
    );
    expect(settledRegions(state)).toEqual([]);
  });

  it("takes the first in board order when two pieces are level", () => {
    const state = board(HEARTLAND, GULF);
    expect(settledRegions(state)).toEqual(["Heartland"]);
  });

  it("lists regions in board order", () => {
    const state = board([...GULF, ...HEARTLAND, ["St. Louis", "Memphis"]]);
    expect(settledRegions(state)).toEqual(["Heartland", "Gulf"]);
  });
});
