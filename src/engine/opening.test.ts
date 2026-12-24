import { describe, expect, it } from "vitest";
import { applyAction } from "./apply.ts";
import { legalActions } from "./legal.ts";
import { boardOf, hasRail, networkOf, ownerOf, tracksOf } from "./network.ts";
import { starterPlayer } from "./setup.ts";
import { inTurn, must, newGame, trackId } from "./testUtils.ts";
import type { Action, ErrorCode, GameState } from "./types.ts";

const home = (state: GameState, city: string): GameState =>
  must(state, {
    type: "chooseHome",
    player: state.players[state.current]!.id,
    city,
  });

const starter = (state: GameState, a: string, b: string): GameState =>
  must(state, {
    type: "placeStarter",
    player: state.players[state.current]!.id,
    track: trackId(a, b),
  });

const errorOf = (state: GameState, action: Action): ErrorCode | undefined =>
  applyAction(state, action).error?.code;

const started = () => home(home(newGame(), "Kansas City"), "Dallas");

describe("choosing homes", () => {
  it("goes in turn order and puts a train there", () => {
    const one = home(newGame(), "Kansas City");
    expect(one.current).toBe(1);
    expect(one.phase).toEqual({ kind: "chooseHome" });
    expect(one.players[0]!.home).toBe("Kansas City");
    expect(one.players[0]!.trains).toEqual([
      {
        position: { at: "city", city: "Kansas City" },
        speed: 5,
        slots: 2,
        cargo: [],
        movesLeft: 5,
      },
    ]);

    const two = home(one, "Dallas");
    expect(two.current).toBe(0);
    expect(two.phase).toEqual({ kind: "starterTrack", pick: 0 });
  });

  it("refuses bad choices", () => {
    const state = home(newGame(), "Kansas City");
    const choose = (player: string, city: string) =>
      errorOf(state, { type: "chooseHome", player, city });
    expect(choose("p1", "Kansas City")).toBe("invalid-target");
    expect(choose("p1", "Seattle")).toBe("invalid-target");
    expect(choose("p1", "constructor")).toBe("invalid-target");
    expect(choose("p1", "Wichita")).toBe("invalid-target");
    expect(choose("p0", "Dallas")).toBe("not-your-turn");
    expect(errorOf(state, { type: "endTurn", player: "p1" })).toBe(
      "wrong-phase",
    );
  });

  it.each([2, 6])("offers every free capital, %i players", (players) => {
    const state = home(newGame(players), "Kansas City");
    const offered = legalActions(state).flatMap((action) =>
      action.type === "chooseHome" ? action.city : [],
    );
    const capitals = [...boardOf(state).cities.values()].flatMap((city) =>
      city.isCapital && city.id !== "Kansas City" ? city.id : [],
    );
    expect(offered).toStrictEqual(capitals);
  });

  it("never throws on an unknown action", () => {
    const action = { type: "constructor", player: "p0" };
    expect(errorOf(newGame(), action as unknown as Action)).toBe("not-allowed");
  });
});

describe("starter tracks", () => {
  it("goes in snake order", () => {
    expect(Array.from({ length: 9 }, (_, i) => starterPlayer(i, 3))).toEqual([
      0, 1, 2, 2, 1, 0, 0, 1, 2,
    ]);
  });

  it("is free and pays no land grant", () => {
    const state = starter(started(), "Kansas City", "Omaha");
    const player = state.players[0]!;
    expect(player.cash).toBe(2000);
    expect(player.ledger.track).toBe(0);
    expect(player.ledger.grants).toBe(0);
    expect(ownerOf(state, trackId("Kansas City", "Omaha"))).toBe("p0");
    expect(tracksOf(state, "p0")).toEqual([trackId("Kansas City", "Omaha")]);
    expect([...networkOf(state, "p0")]).toEqual(["Kansas City", "Omaha"]);
    expect(hasRail(state, "Omaha")).toBe(true);
    expect(hasRail(state, "Dallas")).toBe(false);
    expect(state.current).toBe(1);
    expect(state.phase).toEqual({ kind: "starterTrack", pick: 1 });
  });

  it("allows a track with both ends already in the network", () => {
    const picks = [
      ["Kansas City", "Omaha"],
      ["Dallas", "Houston"],
      ["Dallas", "Tulsa"],
      ["Kansas City", "Des Moines"],
      ["Omaha", "Des Moines"],
    ] as const;
    const state = picks.reduce((s, [a, b]) => starter(s, a, b), started());
    expect(ownerOf(state, trackId("Omaha", "Des Moines"))).toBe("p0");
  });

  it("refuses bad tracks", () => {
    const state = started();
    const place = (track: number, player = "p0") =>
      errorOf(state, { type: "placeStarter", player, track });
    expect(place(trackId("Dallas", "Houston"))).toBe("not-allowed");
    expect(place(trackId("Seattle", "Portland"))).toBe("invalid-target");
    expect(place(9999)).toBe("invalid-target");
    expect(place(trackId("Kansas City", "Omaha"), "p1")).toBe("not-your-turn");

    const next = starter(state, "Kansas City", "Omaha");
    expect(
      errorOf(next, {
        type: "placeStarter",
        player: "p1",
        track: trackId("Kansas City", "Omaha"),
      }),
    ).toBe("invalid-target");
  });

  it("says why a starter track is refused", () => {
    const state = started();
    const message = (from: string, to: string) =>
      applyAction(state, {
        type: "placeStarter",
        player: "p0",
        track: trackId(from, to),
      }).error?.message;
    expect(message("Dallas", "Houston")).toBe(
      "A starter track must touch your home or your own track.",
    );
    expect(message("Kansas City", "Tulsa")).toBe(
      "A starter track must stay inside your home region.",
    );
  });

  it.each([2, 3, 4, 5, 6])("only offers the home region, %i", (players) => {
    let state = newGame(players);
    const { cities, tracks } = boardOf(state);
    while (state.phase.kind !== "turn") {
      const actions = legalActions(state);
      const region = cities.get(state.players[state.current]!.home!)?.region;
      for (const action of actions) {
        if (action.type !== "placeStarter") continue;
        const { from, to } = tracks.get(action.track)!;
        expect(cities.get(from)!.region).toBe(region);
        expect(cities.get(to)!.region).toBe(region);
      }
      state = must(state, actions.at(-1)!);
    }
  });

  it("starts round 1 after three picks each", () => {
    let state = started();
    while (state.phase.kind === "starterTrack") {
      state = must(state, legalActions(state)[0]!);
    }
    expect(state.phase).toEqual({
      kind: "turn",
      buildsLeft: 1,
      upgraded: false,
      taken: {},
    });
    expect(state.round).toBe(1);
    expect(state.current).toBe(0);
    for (const player of state.players) {
      expect(tracksOf(state, player.id)).toHaveLength(3);
      expect(player.trains.map((t) => t.movesLeft)).toEqual([5]);
    }
  });

  it("does not depend on cash", () => {
    const broke = newGame(2, 1, { startingCash: 0 });
    const state = home(home(broke, "Kansas City"), "Dallas");
    expect(state.phase).toEqual({ kind: "starterTrack", pick: 0 });
    const next = starter(state, "Kansas City", "St. Louis");
    expect(next.players[0]!.cash).toBe(0);
  });

  it("skips a pick when every track in reach is taken", () => {
    let state = started();
    const mine = trackId("Kansas City", "Omaha");
    for (const { id, from, to } of boardOf(state).tracks.values())
      if (
        id !== mine &&
        [from, to].some((c) => ["Kansas City", "Omaha"].includes(c))
      )
        state.owners[id] = "p1";
    state = must(state, { type: "placeStarter", player: "p0", track: mine });
    while (state.phase.kind === "starterTrack") {
      expect(state.current).toBe(1);
      state = must(state, legalActions(state)[0]!);
    }
    expect(state.round).toBe(1);
    expect(tracksOf(state, "p0")).toEqual([mine]);
  });
});

describe("legalActions", () => {
  it.each([2, 6])("only offers actions that work (%i players)", (players) => {
    let state = newGame(players);
    while (state.phase.kind !== "turn") {
      const before = structuredClone(state);
      const actions = legalActions(state);
      expect(actions.length).toBeGreaterThan(0);
      for (const action of actions) {
        expect(applyAction(state, action).error).toBeUndefined();
      }
      expect(state).toEqual(before);
      state = must(state, actions.at(-1)!);
    }
    const player = state.players[0]!.id;
    expect(legalActions(state)).toContainEqual({ type: "endTurn", player });
  });

  it("offers nothing when the game is over", () => {
    const state = newGame();
    state.phase = { kind: "gameOver", winners: ["p0"] };
    expect(legalActions(state)).toEqual([]);
    expect(
      errorOf(state, { type: "chooseHome", player: "p0", city: "Dallas" }),
    ).toBe("game-over");
  });
});

describe("test helpers", () => {
  it("inTurn skips setup", () => {
    const state = inTurn(["Kansas City", "Dallas"], {
      own: [[["Kansas City", "Omaha"]], [["Dallas", "Houston"]]],
      cash: [50],
      round: 4,
      rules: { toll: 250 },
    });
    expect(state.phase).toEqual({
      kind: "turn",
      buildsLeft: 1,
      upgraded: false,
      taken: {},
    });
    expect(state.round).toBe(4);
    expect(state.current).toBe(0);
    expect(state.rules.toll).toBe(250);
    expect(state.players.map((p) => p.cash)).toEqual([50, 2000]);
    expect(state.players.map((p) => p.home)).toEqual(["Kansas City", "Dallas"]);
    expect(state.players[1]!.trains[0]!.position).toEqual({
      at: "city",
      city: "Dallas",
    });
    expect(ownerOf(state, trackId("Dallas", "Houston"))).toBe("p1");
    expect(inTurn(["Kansas City", "Dallas"]).round).toBe(1);
  });

  it("trackId throws for cities with no track", () => {
    expect(() => trackId("Kansas City", "Seattle")).toThrow("No track");
  });
});
