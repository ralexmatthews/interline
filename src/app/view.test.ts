import { describe, expect, it } from "vitest";
import { boardFor } from "../data/railMap.ts";
import type { GameState } from "../engine/index.ts";
import {
  inTurn,
  must,
  newGame,
  trackId,
  withCargo,
  withOrder,
} from "../engine/testUtils.ts";
import { floatsBetween, openOrders, turnLeft, viewerOf } from "./view.ts";

const at = (city: string) => {
  const { x, y } = boardFor(2).cities.get(city)!;
  return { x, y };
};

/** Every city wants 1 load of logs, except where told otherwise. */
function logsWanted(state: GameState): GameState {
  for (const city of Object.keys(state.orders))
    state.orders[city] = { cargo: "logs", loads: 1, since: 1 };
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
    expect(seats([null, "roamer", null], 0)).toBe(0);
    expect(seats([null, "roamer", null], 1)).toBe(0);
    expect(seats([null, "roamer", null], 2)).toBe(2);
    expect(seats(["roamer", "roamer", null], 0)).toBe(2);
  });

  it("is the current seat when only bots play", () => {
    expect(seats(["roamer", "roamer"], 1)).toBe(1);
  });
});

describe("open orders", () => {
  const start = () => logsWanted(inTurn(["Dallas", "Chicago"]));
  const names = (game: GameState) => openOrders(game, 0).map((o) => o.city);

  it("lists every city, the train's own first, then the nearest", () => {
    const orders = openOrders(start(), 0);
    expect(orders).toHaveLength(boardFor(2).cities.size);
    expect(orders[0]).toStrictEqual({
      city: "Dallas",
      order: { cargo: "logs", loads: 1, since: 1 },
      pay: 400,
      away: 0,
      ready: false,
    });
    const sorted = orders.toSorted(
      (a, b) => a.away - b.away || a.city.localeCompare(b.city),
    );
    expect(orders).toStrictEqual(sorted);
  });

  it("puts the orders the train can fill on top, nearest of those first", () => {
    let game = withOrder(start(), "Chicago", "ore", 2);
    game = withOrder(game, "Houston", "ore", 1);
    game = withOrder(game, "Dallas", "ore", 3);
    game = withCargo(game, 0, 0, ["ore", "ore"]);
    expect(names(game).slice(0, 3)).toEqual(["Houston", "Chicago", "Dallas"]);
    expect(openOrders(game, 0).map((o) => o.ready)).toEqual([
      true,
      true,
      ...Array(boardFor(2).cities.size - 2).fill(false),
    ]);
  });

  it("shows double pay where the player has earned it", () => {
    const texas = boardFor(2).citiesByRegion.get("Texas/Oklahoma")!;
    const inside = [...boardFor(2).tracks.values()].filter(
      (t) => texas.includes(t.from) && texas.includes(t.to),
    );
    const game = start();
    for (const track of inside) game.owners[track.id] = "p0";
    const pays = openOrders(withOrder(game, "Chicago", "oil", 2), 0);
    expect(pays.find((o) => o.city === "Chicago")!.pay).toBe(2000);
    expect(pays.find((o) => o.city === "Houston")!.pay).toBe(400);
  });

  it("counts from the end of the track the train is on", () => {
    const game = start();
    game.players[0]!.trains[0]!.position = {
      at: "track",
      track: trackId("Dallas", "Houston"),
      to: "Houston",
      left: 1,
    };
    expect(openOrders(game, 0)[0]).toMatchObject({ city: "Houston", away: 1 });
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

  it("shows a toll on the train that pays", () => {
    const state = inTurn(["Dallas", "Chicago"], {
      own: [[], [["Dallas", "Houston"]]],
    });
    const track = trackId("Dallas", "Houston");
    const action = { type: "move", player: "p0", train: 0, track } as const;
    const after = must(state, action);
    expect(floatsBetween(state, after, action)).toEqual([
      { at: at("Dallas"), text: "−$100 toll", player: "p0" },
    ]);
  });

  it("shows the pay for an order at its city", () => {
    let before = inTurn(["Dallas", "Chicago"]);
    before = withOrder(before, "Dallas", "ore", 2);
    before = withCargo(before, 0, 0, ["ore", "ore"]);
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

describe("what is left of a turn", () => {
  /** No moves, no builds, and nothing more to load in Dallas. */
  const spent = () => {
    const game = logsWanted(inTurn(["Dallas", "Chicago"]));
    game.players[0]!.trains[0]!.movesLeft = 0;
    game.phase = {
      kind: "turn",
      buildsLeft: 0,
      upgraded: false,
      taken: { Dallas: 2 },
    };
    return game;
  };
  const nothing = "0 moves and 0 builds left";

  it("is done when nothing can be used", () => {
    expect(turnLeft(spent())).toStrictEqual({ done: true, left: nothing });
  });

  it("is not done with moves and builds left", () => {
    expect(turnLeft(inTurn(["Dallas", "Chicago"]))).toStrictEqual({
      done: false,
      left: "5 moves and 1 build left",
    });
  });

  it("is not done while an order can be filled", () => {
    let game = withOrder(spent(), "Dallas", "grain", 1);
    game = withCargo(game, 0, 0, ["grain"]);
    expect(turnLeft(game)).toStrictEqual({
      done: false,
      left: `${nothing}, an order to fill`,
    });
  });

  it("is not done while there is cargo to load", () => {
    const game = spent();
    if (game.phase.kind === "turn") game.phase.taken = {};
    expect(turnLeft(game)).toStrictEqual({ done: false, left: nothing });
  });

  it("looks at every train", () => {
    const game = spent();
    const { trains } = game.players[0]!;
    trains.push({ ...trains[0]!, position: { at: "city", city: "Houston" } });
    expect(turnLeft(game).done).toBe(false);

    trains[1]!.cargo = ["grain", "grain"];
    expect(turnLeft(game).done).toBe(true);
    const wanting = withOrder(game, "Houston", "grain", 2);
    expect(turnLeft(wanting)).toStrictEqual({
      done: false,
      left: `${nothing}, an order to fill`,
    });
  });
});
