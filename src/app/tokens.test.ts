import { describe, expect, it } from "vitest";
import type { CityId } from "../data/railMap.ts";
import type { GameState } from "../engine/index.ts";
import {
  inTurn,
  must,
  newGame,
  trackId,
  withOffer,
} from "../engine/testUtils.ts";
import { tokensFor, type Token } from "./tokens.ts";
import type { Selection } from "./trip.ts";

type Kind = Token["kind"];
type Options = { selection?: Selection; train?: number };

function tokens(game: GameState, options: Options = {}): Token[] {
  const { selection = null, train = 0 } = options;
  return tokensFor(game, { selection, train, routeChoice: "fastest" });
}

function only<K extends Kind>(kind: K, list: Token[]) {
  return list.filter(
    (token): token is Extract<Token, { kind: K }> => token.kind === kind,
  );
}

const city = (id: CityId): Selection => ({ kind: "city", city: id });
const track = (a: CityId, b: CityId): Selection => ({
  kind: "track",
  track: trackId(a, b),
});

const OWN: [CityId, CityId][] = [
  ["Dallas", "Houston"],
  ["Houston", "New Orleans"],
];

describe("arrows", () => {
  it("point along every built track out of the train's city", () => {
    const game = inTurn(["Dallas", "Chicago"], {
      own: [[["Dallas", "Houston"]], [["Dallas", "Tulsa"]]],
    });
    const arrows = only("arrow", tokens(game));
    expect(arrows.map(({ to, toll, why }) => ({ to, toll, why }))).toEqual(
      expect.arrayContaining([
        { to: "Houston", toll: 0, why: null },
        { to: "Tulsa", toll: 100, why: null },
      ]),
    );
    expect(arrows).toHaveLength(2);
    expect(arrows[0]!.action).toMatchObject({ type: "move", train: 0 });
  });

  it("are faded, with the reason, when the toll cannot be paid", () => {
    const game = inTurn(["Dallas", "Chicago"], {
      cash: [50],
      own: [[], [["Dallas", "Tulsa"]]],
    });
    expect(only("arrow", tokens(game))[0]!.why).toBe(
      "You cannot afford the toll.",
    );
  });

  it("go only onward, with no toll, from partway along a track", () => {
    const game = inTurn(["Dallas", "Chicago"], {
      own: [[["Dallas", "Houston"]], [["Dallas", "Houston"]]],
    });
    game.players[0]!.trains[0]!.position = {
      at: "track",
      track: trackId("Dallas", "Houston"),
      to: "Dallas",
      left: 1,
    };
    expect(only("arrow", tokens(game))).toMatchObject([
      { to: "Dallas", toll: 0, why: null },
    ]);
  });

  it("are gone when the moves are used up", () => {
    const game = inTurn(["Dallas", "Chicago"], { own: [OWN] });
    game.players[0]!.trains[0]!.movesLeft = 0;
    expect(only("arrow", tokens(game))).toEqual([]);
  });

  it("belong to the selected train, and the other one can be picked", () => {
    const game = inTurn(["Dallas", "Chicago"], { own: [OWN] });
    const { trains } = game.players[0]!;
    trains.push(structuredClone(trains[0]!));
    trains[1]!.position = { at: "city", city: "New Orleans" };
    expect(only("train", tokens(game))).toEqual([{ kind: "train", train: 1 }]);
    const second = tokens(game, { train: 1 });
    expect(only("arrow", second).map((a) => a.to)).toEqual(["Houston"]);
    expect(only("train", second)).toEqual([{ kind: "train", train: 0 }]);
  });
});

describe("ticket stubs", () => {
  it("lie only in the city the train is in", () => {
    const base = inTurn(["Dallas", "Chicago"]);
    for (const region of Object.keys(base.offers)) base.offers[region] = [];
    const here = withOffer(base, "Dallas", "Houston");
    const { state } = withOffer(here.state, "Chicago", "Dallas");
    expect(only("stub", tokens(state))).toMatchObject([
      { ticket: here.ticket, why: null, action: { type: "claim" } },
    ]);
  });

  it("are faded when the train is full", () => {
    const { state, ticket } = withOffer(
      inTurn(["Dallas", "Chicago"]),
      "Dallas",
      "Houston",
    );
    state.players[0]!.trains[0]!.tickets = [ticket, ticket];
    for (const stub of only("stub", tokens(state)))
      expect(stub.why).toBe("That train cannot hold another ticket.");
  });
});

describe("the workshop", () => {
  it("opens in a capital until an upgrade is bought this turn", () => {
    const game = inTurn(["Dallas", "Chicago"]);
    expect(only("workshop", tokens(game))).toEqual([
      { kind: "workshop", train: 0 },
    ]);
    game.phase = { kind: "turn", buildsLeft: 1, upgraded: true, taken: {} };
    expect(only("workshop", tokens(game))).toEqual([]);
  });

  it("is not in other cities", () => {
    expect(only("workshop", tokens(inTurn(["Houston", "Chicago"])))).toEqual(
      [],
    );
  });
});

describe("setting up", () => {
  it("offers the tapped city as home", () => {
    const game = newGame(2);
    expect(tokens(game)).toEqual([]);
    expect(tokens(game, { selection: city("Dallas") })).toMatchObject([
      { kind: "home", city: "Dallas", why: null },
    ]);
    const next = must(game, {
      type: "chooseHome",
      player: "p0",
      city: "Dallas",
    });
    const [token] = only("home", tokens(next, { selection: city("Dallas") }));
    expect(token!.why).toMatch(/already someone's home/);
  });

  it("places a tapped starter track for free", () => {
    let game = newGame(2);
    game = must(game, { type: "chooseHome", player: "p0", city: "Dallas" });
    game = must(game, { type: "chooseHome", player: "p1", city: "Chicago" });
    expect(tokens(game, { selection: track("Dallas", "Houston") })).toEqual([
      {
        kind: "build",
        track: trackId("Dallas", "Houston"),
        cost: 0,
        grant: 0,
        spike: false,
        action: {
          type: "placeStarter",
          player: "p0",
          track: trackId("Dallas", "Houston"),
        },
        why: null,
      },
    ]);
    const far = tokens(game, { selection: track("Chicago", "Milwaukee") });
    expect(only("build", far)[0]!.why).toMatch(/must touch your home/);
  });
});

describe("the hammer", () => {
  it("shows the price and grant of a tapped track", () => {
    const game = inTurn(["Dallas", "Chicago"]);
    const list = tokens(game, { selection: track("Dallas", "Houston") });
    expect(only("build", list)).toMatchObject([
      { cost: 400, grant: 600, spike: false, why: null },
    ]);
  });

  it("carries the engine's reason when out of reach", () => {
    const game = inTurn(["Dallas", "Chicago"]);
    const list = tokens(game, { selection: track("Chicago", "Milwaukee") });
    expect(only("build", list)[0]!.why).toMatch(/must touch your network/);
  });
});

describe("riding further", () => {
  it("offers one ride when the fastest way is also the cheapest", () => {
    const game = inTurn(["Dallas", "Chicago"], { own: [OWN] });
    const rides = only(
      "ride",
      tokens(game, { selection: city("New Orleans") }),
    );
    expect(rides).toMatchObject([
      { choice: "fastest", at: "New Orleans", shown: true, stop: null },
    ]);
    expect(rides[0]!.route).toMatchObject({ spaces: 5, turns: 1 });
  });

  it("offers both ways when they differ", () => {
    const game = inTurn(["Dallas", "Chicago"], {
      own: [
        [
          ["Dallas", "Little Rock"],
          ["Little Rock", "Memphis"],
          ["Memphis", "Jackson"],
        ],
        [["Dallas", "Jackson"]],
      ],
    });
    const rides = only("ride", tokens(game, { selection: city("Jackson") }));
    expect(rides.map((r) => [r.choice, r.shown])).toEqual([
      ["fastest", true],
      ["cheapest", false],
    ]);
  });

  it("adds the hammer for the first gap on the way", () => {
    const game = inTurn(["Dallas", "Chicago"], {
      own: [[["Dallas", "Houston"]]],
    });
    const list = tokens(game, { selection: city("New Orleans") });
    expect(only("build", list)).toMatchObject([
      { track: trackId("Houston", "New Orleans"), why: null },
    ]);
    expect(only("ride", list)[0]!.stop).toBeNull();
  });

  it("goes to the pickup first, then leaves claiming to the stub", () => {
    const { state, ticket } = withOffer(
      inTurn(["Dallas", "Chicago"], { own: [OWN] }),
      "Houston",
      "New Orleans",
    );
    const selection: Selection = { kind: "ticket", ticket: ticket.id };
    expect(only("ride", tokens(state, { selection }))[0]!.at).toBe("Houston");
    state.players[0]!.trains[0]!.position = { at: "city", city: "Houston" };
    const there = tokens(state, { selection });
    expect(only("ride", there)).toEqual([]);
    expect(only("stub", there).length).toBeGreaterThan(0);
  });

  it("offers nothing for the city the train is in", () => {
    const game = inTurn(["Dallas", "Chicago"], { own: [OWN] });
    expect(only("ride", tokens(game, { selection: city("Dallas") }))).toEqual(
      [],
    );
  });
});

describe("when nobody can press", () => {
  it("shows nothing on a bot's turn or after the end", () => {
    const game = inTurn(["Dallas", "Chicago"], { own: [OWN] });
    game.players[0]!.bot = "balanced";
    expect(tokens(game, { selection: city("New Orleans") })).toEqual([]);
    game.players[0]!.bot = null;
    game.phase = { kind: "gameOver", winners: ["p0"] };
    expect(tokens(game, { selection: city("New Orleans") })).toEqual([]);
  });
});
