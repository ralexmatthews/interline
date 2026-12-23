import { describe, expect, it } from "vitest";
import { boardFor } from "../data/railMap.ts";
import type { GameState } from "../engine/index.ts";
import {
  inTurn,
  must,
  newGame,
  trackId,
  withCargo,
  withOffer,
  withOrder,
} from "../engine/testUtils.ts";
import { floatsBetween, goalsFor, nearestFirst, viewerOf } from "./view.ts";

const at = (city: string) => {
  const { x, y } = boardFor(2).cities.get(city)!;
  return { x, y };
};

function noOffers(state: GameState): GameState {
  for (const region of Object.keys(state.offers)) state.offers[region] = [];
  return state;
}

describe("whose view it is", () => {
  const seats = (bots: (string | null)[], current: number) => {
    const game = newGame(bots.length);
    bots.forEach((bot, i) => (game.players[i]!.bot = bot));
    game.current = current;
    return viewerOf(game);
  };

  it("is the person playing, or the last person who played", () => {
    expect(seats([null, "balanced", null], 0)).toBe(0);
    expect(seats([null, "balanced", null], 1)).toBe(0);
    expect(seats([null, "balanced", null], 2)).toBe(2);
    expect(seats(["balanced", "balanced", null], 0)).toBe(2);
  });

  it("is the current seat when only bots play", () => {
    expect(seats(["balanced", "balanced"], 1)).toBe(1);
  });
});

describe("goals", () => {
  it("lists where every ticket on a train is going", () => {
    const { state, ticket } = withOffer(
      inTurn(["Dallas", "Chicago"]),
      "Dallas",
      "Houston",
    );
    const other = withOffer(state, "Chicago", "Milwaukee").ticket;
    state.players[0]!.trains[0]!.tickets = [ticket];
    state.players[1]!.trains[0]!.tickets = [other];
    expect(goalsFor(state, 0)).toEqual([
      {
        city: "Houston",
        player: "p0",
        payout: ticket.payout,
        ticket: ticket.id,
        mine: true,
      },
      {
        city: "Milwaukee",
        player: "p1",
        payout: other.payout,
        ticket: other.id,
        mine: false,
      },
    ]);
  });
});

describe("tickets by distance", () => {
  it("starts with the train's own city, then the nearest", () => {
    let game = noOffers(inTurn(["Dallas", "Chicago"]));
    game = withOffer(game, "Chicago", "Dallas").state;
    game.offers["Texas/Oklahoma"] = [
      withOffer(game, "Houston", "Dallas").ticket,
      withOffer(game, "Dallas", "Amarillo").ticket,
      withOffer(game, "Dallas", "Chicago").ticket,
    ];
    const groups = nearestFirst(game, 0);
    expect(groups.map((g) => [g.city, g.away])).toEqual([
      ["Dallas", 0],
      ["Houston", 2],
      ["Chicago", 9],
    ]);
    expect(groups[0]!.tickets.map((t) => t.to)).toEqual([
      "Chicago",
      "Amarillo",
    ]);
  });

  it("counts from the end of the track the train is on", () => {
    let game = noOffers(inTurn(["Dallas", "Chicago"]));
    game = withOffer(game, "Houston", "Dallas").state;
    game.players[0]!.trains[0]!.position = {
      at: "track",
      track: trackId("Dallas", "Houston"),
      to: "Houston",
      left: 1,
    };
    expect(nearestFirst(game, 0)[0]!.away).toBe(1);
  });
});

describe("money that floats up", () => {
  it("shows the cost and grant on a new track", () => {
    const before = inTurn(["Dallas", "Chicago"]);
    const track = trackId("Dallas", "Houston");
    const action = { type: "build", player: "p0", track } as const;
    const after = must(before, action);
    expect(floatsBetween(before, after, action)).toEqual([
      {
        at: {
          x: (at("Dallas").x + at("Houston").x) / 2,
          y: (at("Dallas").y + at("Houston").y) / 2,
        },
        text: "−$400, +$600 grant",
        player: "p0",
      },
    ]);
  });

  it("shows a payout at its city, and a toll on the train that pays", () => {
    const { state, ticket } = withOffer(
      inTurn(["Dallas", "Chicago"], { own: [[], [["Dallas", "Houston"]]] }),
      "Dallas",
      "Houston",
    );
    state.players[0]!.trains[0]!.tickets = [ticket];
    const track = trackId("Dallas", "Houston");
    const action = { type: "move", player: "p0", train: 0, track } as const;
    const after = must(state, action);
    expect(floatsBetween(state, after, action)).toEqual([
      { at: at("Dallas"), text: "−$100 toll", player: "p0" },
      { at: at("Houston"), text: "+$200", player: "p0" },
    ]);
  });

  it("shows the pay for an order at its city", () => {
    let before = inTurn(["Dallas", "Chicago"]);
    before = withOrder(before, "Dallas", "coal", 2);
    before = withCargo(before, 0, 0, ["coal", "coal"]);
    const action = { type: "deliver", player: "p0", train: 0 } as const;
    const after = must(before, action);
    expect(floatsBetween(before, after, action)).toEqual([
      { at: at("Dallas"), text: "+$1,000", player: "p0" },
    ]);
  });

  it("shows an upgrade beside the train that bought it", () => {
    const before = inTurn(["Kansas City", "Chicago"]);
    const { trains } = before.players[0]!;
    trains.push(structuredClone(trains[0]!));
    trains[1]!.position = { at: "city", city: "Dallas" };
    const action = {
      type: "upgrade",
      player: "p0",
      train: 1,
      upgrade: "crew",
    } as const;
    const after = must(before, action);
    expect(floatsBetween(before, after, action)).toEqual([
      { at: at("Dallas"), text: "−$1,000", player: "p0" },
    ]);
  });

  it("stays quiet when no money moves", () => {
    const before = inTurn(["Dallas", "Chicago"]);
    const action = { type: "endTurn", player: "p0" } as const;
    const after = must(before, action);
    expect(floatsBetween(before, after, action)).toEqual([]);
  });
});
