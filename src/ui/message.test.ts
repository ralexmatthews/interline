import { describe, expect, it } from "vitest";
import { tripFor, type Selection } from "../app/trip.ts";
import type { GameState } from "../engine/index.ts";
import {
  inTurn,
  must,
  newGame,
  trackId,
  withOrder,
} from "../engine/testUtils.ts";
import { messageFor } from "./message.ts";

function message(game: GameState, selection: Selection | null = null) {
  const trip = tripFor(game, 0, selection);
  return messageFor(game, { selection, trip, routeChoice: "fastest", log: [] });
}

describe("the message bar", () => {
  it("walks a player through setup", () => {
    let game = newGame(2);
    expect(message(game)).toBe("P0: tap a capital to make it your home.");
    game = must(game, { type: "chooseHome", player: "p0", city: "Dallas" });
    game = must(game, { type: "chooseHome", player: "p1", city: "Chicago" });
    expect(message(game)).toBe(
      "P0: place 3 more free tracks in Texas/Oklahoma. Tap the ties.",
    );
  });

  it("says where a city is while a home is being picked", () => {
    const game = newGame(2);
    expect(message(game, { kind: "city", city: "Dallas" })).toBe(
      "Dallas is the capital of Texas/Oklahoma and makes oil.",
    );
    expect(message(game, { kind: "city", city: "Houston" })).toBe(
      "Houston is in Texas/Oklahoma and makes oil.",
    );
  });

  it("says what a city makes and wants during play", () => {
    let game = inTurn(["Dallas", "Chicago"]);
    game = withOrder(game, "Omaha", "ore", 2);
    game.players[0]!.trains[0]!.position = { at: "city", city: "Omaha" };
    expect(message(game, { kind: "city", city: "Omaha" })).toBe(
      "Omaha makes logs and wants 2 loads of ore for $1,000.",
    );
  });

  it("says how fast an order gains value", () => {
    let game = inTurn(["Omaha", "Chicago"], {
      round: 3,
      rules: { orderGrowth: 100 },
    });
    game = withOrder(game, "Omaha", "ore", 1);
    game.orders.Omaha!.since = 1;
    expect(message(game, { kind: "city", city: "Omaha" })).toBe(
      "Omaha makes logs and wants 1 load of ore for $600, up $100 a round.",
    );
  });

  it("adds the city's cargo to a trip that ends somewhere else", () => {
    let game = inTurn(["Dallas", "Chicago"]);
    game = withOrder(game, "Omaha", "ore", 2);
    expect(message(game, { kind: "city", city: "Omaha" })).toMatch(
      /^To Omaha: .+\. Omaha makes logs and wants 2 loads of ore for \$1,000\.$/,
    );
  });

  it("greets each person, with a hint in the first round", () => {
    expect(message(inTurn(["Dallas", "Chicago"]))).toBe(
      "P0's turn. Tap an arrow to ride, or bare ties to build.",
    );
    expect(message(inTurn(["Dallas", "Chicago"], { round: 2 }))).toBe(
      "P0's turn.",
    );
  });

  it("is quiet once the turn is under way", () => {
    const game = inTurn(["Dallas", "Chicago"], { round: 2 });
    game.players[0]!.trains[0]!.movesLeft = 3;
    expect(message(game)).toBeNull();
  });

  it("explains a track that could be built", () => {
    const game = inTurn(["Dallas", "Chicago"]);
    const track = trackId("Dallas", "Houston");
    expect(message(game, { kind: "track", track })).toBe(
      "Dallas–Houston: 2 spaces for $400, then a $600 land grant.",
    );
  });

  it("sums up a trip, with what is in the way", () => {
    const game = inTurn(["Dallas", "Chicago"], {
      cash: [500],
      own: [[], [["Dallas", "Houston"]]],
    });
    expect(message(game, { kind: "city", city: "New Orleans" })).toBe(
      "To New Orleans: 5 spaces, 1 turn, $100 tolls, $600 of track. You are $200 short. New Orleans makes oil and wants 1 load of grain for $400.",
    );
  });

  it("describes the city a train is already in", () => {
    let game = inTurn(["Dallas", "Chicago"]);
    game = withOrder(game, "Dallas", "grain", 1);
    expect(message(game, { kind: "city", city: "Dallas" })).toBe(
      "Dallas makes oil and wants 1 load of grain for $400.",
    );
  });

  it("tells what a bot just did", () => {
    const game = inTurn(["Dallas", "Chicago"]);
    game.players[0]!.bot = "roamer";
    expect(message(game)).toBe("P0 is playing.");
    const change = { kind: "home", player: "p0", city: "Dallas" } as const;
    const log = [{ id: 0, round: 0, change }];
    expect(
      messageFor(game, {
        selection: null,
        trip: null,
        routeChoice: "fastest",
        log,
      }),
    ).toBe("P0 starts in Dallas.");
  });
});
