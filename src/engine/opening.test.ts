import { describe, expect, it } from "vitest";
import { applyAction } from "./apply.ts";
import { legalActions } from "./legal.ts";
import { hasRail, networkOf, ownerOf, tracksOf } from "./network.ts";
import { starterPlayer } from "./setup.ts";
import { inTurn, must, newGame, trackId, withOffer } from "./testUtils.ts";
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
        tickets: [],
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
    expect(choose("p0", "Dallas")).toBe("not-your-turn");
    expect(errorOf(state, { type: "endTurn", player: "p1" })).toBe(
      "wrong-phase",
    );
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

  it("charges the normal cost and pays no land grant", () => {
    const state = starter(started(), "Kansas City", "Omaha");
    const player = state.players[0]!;
    expect(player.cash).toBe(1600);
    expect(player.ledger.track).toBe(400);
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

  it("refuses a track the player cannot afford", () => {
    const broke = started();
    broke.players[0]!.cash = 399;
    expect(
      errorOf(broke, {
        type: "placeStarter",
        player: "p0",
        track: trackId("Kansas City", "Omaha"),
      }),
    ).toBe("cannot-afford");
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
    state.players[0]!.cash = 399;
    expect(message("Kansas City", "Omaha")).toBe("You need $400 in cash.");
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
    });
    expect(state.round).toBe(1);
    expect(state.current).toBe(0);
    for (const player of state.players) {
      expect(tracksOf(state, player.id)).toHaveLength(3);
      expect(player.trains.map((t) => t.movesLeft)).toEqual([5]);
    }
  });

  it("goes straight to round 1 when nobody can afford a track", () => {
    const poor = newGame(2, 1, { startingCash: 199 });
    const state = home(home(poor, "Kansas City"), "Dallas");
    expect(state.phase.kind).toBe("turn");
    expect(state.round).toBe(1);
    expect(state.owners).toEqual({});
  });

  it("skips a pick the player cannot afford", () => {
    const homes = [
      "New Orleans",
      "Seattle",
      "Denver",
      "Phoenix",
      "Minneapolis",
      "New York",
    ];
    let state = homes.reduce(home, newGame(6));
    state = starter(state, "New Orleans", "Miami");
    while (
      state.phase.kind === "starterTrack" &&
      !(state.current === 0 && state.phase.pick === 11)
    ) {
      state = must(state, legalActions(state)[0]!);
    }
    state = starter(state, "Miami", "Jacksonville");
    expect(state.players[0]!.cash).toBe(0);
    expect(state.phase).toEqual({ kind: "starterTrack", pick: 13 });
    expect(state.current).toBe(1);

    while (state.phase.kind === "starterTrack") {
      state = must(state, legalActions(state)[0]!);
    }
    expect(state.phase.kind).toBe("turn");
    expect(state.round).toBe(1);
    expect(tracksOf(state, "p0")).toHaveLength(2);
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

  it("withOffer replaces the first offer with a new ticket", () => {
    const base = inTurn(["Kansas City", "Dallas"]);
    const before = structuredClone(base);
    const { state, ticket } = withOffer(base, "Kansas City", "Chicago");
    expect(ticket).toMatchObject({ id: base.nextTicketId, payout: 1000 });
    expect(state.nextTicketId).toBe(base.nextTicketId + 1);
    expect(state.offers.Heartland).toEqual([
      ticket,
      ...base.offers.Heartland!.slice(1),
    ]);
    expect(base).toEqual(before);
  });

  it("trackId throws for cities with no track", () => {
    expect(() => trackId("Kansas City", "Seattle")).toThrow("No track");
  });
});
