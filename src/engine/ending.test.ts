import { describe, expect, it } from "vitest";
import { otherEnd, type CityId } from "../data/railMap.ts";
import { applyAction } from "./apply.ts";
import { legalActions } from "./legal.ts";
import { allSettled, boardOf, connectedRegions } from "./network.ts";
import { scoreOf, winnersOf } from "./scoring.ts";
import { inTurn, must, trackId } from "./testUtils.ts";
import type { Action, GameState } from "./types.ts";

type Pair = [CityId, CityId];

const SPIKE: Pair[] = [
  ["Kansas City", "St. Louis"],
  ["Kansas City", "Omaha"],
  ["Kansas City", "Des Moines"],
  ["Des Moines", "Chicago"],
  ["Chicago", "Milwaukee"],
  ["Chicago", "Grand Rapids"],
  ["Chicago", "Indianapolis"],
  ["Kansas City", "Tulsa"],
  ["Oklahoma City", "Tulsa"],
  ["Dallas", "Oklahoma City"],
  ["Dallas", "Houston"],
  ["Houston", "New Orleans"],
  ["New Orleans", "Mobile"],
  ["New Orleans", "Jackson"],
  ["Memphis", "Jackson"],
];
const LAST: Pair = ["Memphis", "Jackson"];
const ALL_BUT_LAST = SPIKE.slice(0, -1);

const GULF: Pair[] = [
  ["New Orleans", "Mobile"],
  ["New Orleans", "Jackson"],
  ["Memphis", "Jackson"],
  ["Memphis", "Little Rock"],
  ["Birmingham", "Jackson"],
];

const without = (tracks: Pair[], a: CityId, b: CityId): Pair[] =>
  tracks.filter(([x, y]) => x !== a || y !== b);

const board = (own: Pair[][], cash?: number[]) =>
  inTurn(["Kansas City", "Dallas"], { own, cash });

const split = (tracks: Pair[]) =>
  board([
    tracks.filter((_, i) => i % 2 === 0),
    tracks.filter((_, i) => i % 2 === 1),
  ]);

const current = (state: GameState) => state.players[state.current]!.id;

const build = (state: GameState, [a, b]: Pair): Action => ({
  type: "build",
  player: current(state),
  track: trackId(a, b),
});

const endTurn = (state: GameState): GameState =>
  must(state, { type: "endTurn", player: current(state) });

/** Ends turns until the game is over, counting each player's. */
function playOut(start: GameState) {
  let state = start;
  const turns: Record<string, number> = {};
  while (state.phase.kind !== "gameOver") {
    turns[current(state)] = (turns[current(state)] ?? 0) + 1;
    state = endTurn(state);
    expect(state.round).toBeLessThan(30);
  }
  return { state, turns };
}

describe("allSettled", () => {
  it("counts everyone's track", () => {
    expect(allSettled(split(SPIKE))).toBe(true);
  });

  it("can include one more track", () => {
    const state = split(ALL_BUT_LAST);
    expect(allSettled(state)).toBe(false);
    expect(allSettled(state, trackId(...LAST))).toBe(true);
    expect(state.owners).not.toHaveProperty(String(trackId(...LAST)));
  });

  it("needs one network", () => {
    const tracks = without(SPIKE, "Des Moines", "Chicago");
    expect(allSettled(split([...tracks, ["Green Bay", "Milwaukee"]]))).toBe(
      false,
    );
  });

  it("needs enough cities in every region", () => {
    const tracks = without(
      without(SPIKE, "Chicago", "Indianapolis"),
      "Chicago",
      "Grand Rapids",
    );
    expect(allSettled(split(tracks))).toBe(false);
  });
});

describe("allSettled and capitals", () => {
  it("needs the capital, however many other cities are linked", () => {
    // Gulf is reached from Springfield and never through New Orleans.
    const state = split([
      ...SPIKE.filter((pair) => !pair.includes("New Orleans")),
      ["Kansas City", "Springfield"],
      ["Springfield", "Memphis"],
      ["Memphis", "Little Rock"],
      ["Memphis", "Birmingham"],
    ]);
    expect(allSettled(state)).toBe(false);
    expect(allSettled(state, trackId("New Orleans", "Jackson"))).toBe(true);
  });
});

describe("turns after a spike in the last round", () => {
  /** Plays from round 1 and drives in `round`, on `seat`'s turn. */
  function driveAt(
    start: GameState,
    seat: number,
    round: number,
    drive: (state: GameState) => Action,
  ) {
    let state = start;
    const turns: Record<string, number> = {};
    while (state.round < round || state.current !== seat) {
      turns[current(state)] = (turns[current(state)] ?? 0) + 1;
      state = endTurn(state);
    }
    state = must(state, drive(state));
    expect(state.spikeBy).toBe(`p${seat}`);
    const rest = playOut(state);
    for (const [player, count] of Object.entries(rest.turns))
      turns[player] = (turns[player] ?? 0) + count;
    return { state: rest.state, turns };
  }

  it.each([0, 1])("gives both players 21 when seat %i drives it", (seat) => {
    const own = seat === 0 ? [ALL_BUT_LAST] : [[], ALL_BUT_LAST];
    const { state, turns } = driveAt(board(own), seat, 20, (s) =>
      build(s, LAST),
    );
    expect(state.round).toBe(21);
    expect(turns).toEqual({ p0: 21, p1: 21 });
  });

  it.each([0, 1, 2])(
    "gives all 3 players 21 when seat %i drives it",
    (seat) => {
      const start = inTurn(["Kansas City", "Dallas", "Chicago"]);
      const { tracks, tracksAt } = boardOf(start);
      // Everything is built except the tracks into Atlanta, a capital.
      const missing = tracksAt.get("Atlanta")!;
      for (const id of tracks.keys())
        if (!missing.includes(id)) start.owners[id] = "p0";
      const last = missing[0]!;
      const neighbor = otherEnd(tracks.get(last)!, "Atlanta");
      start.players[seat]!.trains[0]!.position = { at: "city", city: neighbor };

      const { state, turns } = driveAt(start, seat, 20, (s) => ({
        type: "build",
        player: current(s),
        track: last,
      }));
      expect(state.round).toBe(21);
      expect(turns).toEqual({ p0: 21, p1: 21, p2: 21 });
    },
  );
});

describe("the Golden Spike", () => {
  const atRound = (round: number, builder: 0 | 1) => {
    let state = inTurn(["Kansas City", "Dallas"], {
      own: builder === 0 ? [ALL_BUT_LAST] : [[], ALL_BUT_LAST],
      round,
    });
    if (builder === 1) state = endTurn(state);
    return state;
  };

  it.each([0, 1] as const)("is driven by player %i", (builder) => {
    const start = atRound(7, builder);
    const driven = must(start, build(start, LAST));
    expect(driven.spikeBy).toBe(`p${builder}`);
    expect(driven.finalRound).toBe(8);
    expect(driven.phase.kind).toBe("turn");

    const { state, turns } = playOut(driven);
    expect(state.round).toBe(8);
    expect(turns).toEqual(builder === 0 ? { p0: 2, p1: 2 } : { p0: 1, p1: 2 });
  });

  it("is not moved by a later build", () => {
    let state = atRound(7, 1);
    state = must(state, build(state, LAST));
    state = endTurn(endTurn(state));
    state = must(state, build(state, ["Kansas City", "Wichita"]));
    expect(state).toMatchObject({ spikeBy: "p1", finalRound: 8 });
  });

  it("is not driven by a build that leaves a region unsettled", () => {
    let state = board([without(ALL_BUT_LAST, "New Orleans", "Mobile")]);
    state = must(state, build(state, LAST));
    expect(state).toMatchObject({ spikeBy: null, finalRound: null });
  });

  it("ends after the round cap without a spike", () => {
    const { state, turns } = playOut(board([]));
    expect(state.round).toBe(20);
    expect(turns).toEqual({ p0: 20, p1: 20 });
  });

  it("runs past the round cap when driven in the last round", () => {
    const start = atRound(20, 0);
    const { state } = playOut(must(start, build(start, LAST)));
    expect(state.round).toBe(21);
  });

  it("names the winners and allows nothing more", () => {
    const start = inTurn(["Kansas City", "Dallas"], {
      cash: [2000, 3000],
      round: 20,
    });
    const { state } = playOut(start);
    expect(state.phase).toEqual({ kind: "gameOver", winners: ["p1"] });
    expect(legalActions(state)).toEqual([]);
    const actions: Action[] = [
      { type: "endTurn", player: "p0" },
      { type: "endTurn", player: "p1" },
      build(state, ["Kansas City", "Omaha"]),
      { type: "chooseHome", player: "p0", city: "Omaha" },
    ];
    for (const action of actions)
      expect(applyAction(state, action).error?.code).toBe("game-over");
  });
});

describe("scoring", () => {
  it("adds cash points and connected regions", () => {
    const state = board([GULF], [2499]);
    expect(connectedRegions(state, "p0")).toEqual(["Gulf"]);
    expect(scoreOf(state, "p0")).toBe(14);
  });

  const around: Pair[] = [
    ...without(GULF, "Memphis", "Little Rock"),
    ["Springfield", "Little Rock"],
    ["Springfield", "Memphis"],
  ];

  it("allows a route through another region", () => {
    expect(connectedRegions(board([around]), "p0")).toEqual(["Gulf"]);
  });

  it("does not use a rival's track", () => {
    const state = board([
      without(around, "Springfield", "Memphis"),
      [["Springfield", "Memphis"]],
    ]);
    expect(connectedRegions(state, "p0")).toEqual([]);
  });

  it("lets two players score one region", () => {
    const state = board([
      GULF,
      [
        ["Little Rock", "Jackson"],
        ["Jackson", "Mobile"],
        ["Birmingham", "Mobile"],
        ["Memphis", "Birmingham"],
        ["Dallas", "Little Rock"],
        ["Dallas", "Houston"],
        ["Houston", "New Orleans"],
      ],
    ]);
    expect(connectedRegions(state, "p0")).toEqual(["Gulf"]);
    expect(connectedRegions(state, "p1")).toEqual(["Gulf"]);
  });
});

describe("ties", () => {
  it("goes to the higher score first", () => {
    const state = board([GULF], [0, 1500]);
    state.players[1]!.delivered = 9;
    expect(winnersOf(state)).toEqual(["p1"]);
  });

  it("goes to more connected regions", () => {
    const state = board([[], GULF], [1250, 0]);
    state.players[0]!.delivered = 9;
    expect(scoreOf(state, "p0")).toBe(scoreOf(state, "p1"));
    expect(winnersOf(state)).toEqual(["p1"]);
  });

  it("then to more deliveries", () => {
    const state = board([]);
    state.players[1]!.delivered = 1;
    expect(winnersOf(state)).toEqual(["p1"]);
  });

  it("is shared when all are equal, in turn order", () => {
    const state = inTurn(["Kansas City", "Dallas", "Chicago"], {
      cash: [1000, 0, 1000],
    });
    expect(winnersOf(state)).toEqual(["p0", "p2"]);
  });
});
