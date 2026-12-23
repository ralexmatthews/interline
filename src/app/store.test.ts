import { afterEach, describe, expect, it, vi } from "vitest";
import type * as Decide from "../bots/decide.ts";
import { decide, newMemories, type BotMemory } from "../bots/decide.ts";
import {
  type Action,
  type GameState,
  type PlayerSetup,
} from "../engine/index.ts";
import { inTurn, trackId, withOffer } from "../engine/testUtils.ts";
import { loadGame, writeGame } from "./save.ts";
import { createGameStore, isBotTurn } from "./store.ts";
import { memoryStorage } from "./testStorage.ts";

/** Lets a test choose what a bot does. */
const scripted = vi.hoisted(() => ({ action: null as Action | null }));
vi.mock("../bots/decide.ts", async (importOriginal) => {
  const real = await importOriginal<typeof Decide>();
  return {
    ...real,
    decide: (state: GameState, memory: BotMemory) =>
      scripted.action
        ? { action: scripted.action, memory }
        : real.decide(state, memory),
  };
});
afterEach(() => {
  scripted.action = null;
});

const ANN: PlayerSetup = { name: "Ann", bot: null };
const BO: PlayerSetup = { name: "Bo", bot: null };
const BOT: PlayerSetup = { name: "Bot", bot: "roamer" };

function open(storage = memoryStorage()) {
  return createGameStore({ storage, newSeed: () => 42 });
}

/** A store resuming the given state. */
function resuming(state: GameState) {
  const storage = memoryStorage();
  const bots = newMemories(1, state.players.length);
  const flags = state.players.map(() => null);
  writeGame(storage, { state, bots, log: [], flags });
  return { store: open(storage), storage };
}

const DALLAS_HOUSTON = trackId("Dallas", "Houston");

describe("the game store", () => {
  it("starts at the menu, and a new game is saved at once", () => {
    const storage = memoryStorage();
    const store = open(storage);
    expect(store.getState()).toMatchObject({ screen: "menu", game: null });
    store.getState().newGame([ANN, BO]);
    const { game, screen } = store.getState();
    expect(screen).toBe("game");
    expect(loadGame(storage)).toMatchObject({ save: { state: game } });
  });

  it("applies and saves an action, and logs what happened", () => {
    const storage = memoryStorage();
    const store = open(storage);
    store.getState().newGame([ANN, BO]);
    const action: Action = { type: "chooseHome", player: "p0", city: "Dallas" };
    store.getState().select({ kind: "city", city: "Dallas" });
    expect(store.getState().act(action)).toBe(true);
    const { game, log, selection } = store.getState();
    expect(game!.players[0]!.home).toBe("Dallas");
    expect(log.map((entry) => entry.change.kind)).toStrictEqual(["home"]);
    expect(selection).toBeNull();
    expect(loadGame(storage)).toMatchObject({ save: { state: game, log } });
  });

  it("shows the engine's message when an action is refused", () => {
    const { store } = resuming(inTurn(["Dallas", "Chicago"], { cash: [0] }));
    const before = store.getState().game;
    const build: Action = {
      type: "build",
      player: "p0",
      track: DALLAS_HOUSTON,
    };
    expect(store.getState().act(build)).toBe(false);
    expect(store.getState().game).toBe(before);
    expect(store.getState().notice).toMatch(/You need \$400/);
    store.getState().select(null);
    expect(store.getState().notice).toBeNull();
  });

  it("does not let a stale End turn end the next player's turn", () => {
    const { store } = resuming(inTurn(["Dallas", "Chicago"]));
    const end: Action = { type: "endTurn", player: "p0" };
    store.getState().act(end);
    expect(store.getState().act(end)).toBe(false);
    expect(store.getState().game!.current).toBe(1);
  });

  it("goes on when the browser will not save", () => {
    const storage = memoryStorage();
    storage.setItem = () => {
      throw new Error("full");
    };
    const store = open(storage);
    store.getState().newGame([ANN, BO]);
    expect(store.getState().saveFailed).toBe(true);
    const action: Action = { type: "chooseHome", player: "p0", city: "Dallas" };
    expect(store.getState().act(action)).toBe(true);
  });

  it("shows why a save was refused until a new game starts", () => {
    const storage = memoryStorage();
    storage.setItem("rail-game.save", "{ nope");
    const store = open(storage);
    expect(store.getState()).toMatchObject({ screen: "menu", game: null });
    expect(store.getState().refused).toMatch(/read/);
    store.getState().newGame([ANN, BO]);
    expect(store.getState().refused).toBeNull();
  });

  it("can leave for the menu and come back", () => {
    const { store } = resuming(inTurn(["Dallas", "Chicago"]));
    expect(store.getState().screen).toBe("game");
    store.getState().leave();
    expect(store.getState().screen).toBe("menu");
    store.getState().resume();
    expect(store.getState().screen).toBe("game");
  });
});

describe("selecting", () => {
  it("keeps a claimed ticket selected, on the train that holds it", () => {
    const base = inTurn(["Dallas", "Chicago"]);
    base.players[0]!.trains.push(structuredClone(base.players[0]!.trains[0]!));
    const { state, ticket } = withOffer(base, "Dallas", "Houston");
    const { store } = resuming(state);
    store.getState().select({ kind: "ticket", ticket: ticket.id });
    store
      .getState()
      .act({ type: "claim", player: "p0", train: 1, ticket: ticket.id });
    expect(store.getState()).toMatchObject({
      selection: { kind: "ticket", ticket: ticket.id },
      train: 1,
    });
  });

  it("clears a ticket that a bot claims", () => {
    const base = inTurn(["Chicago", "Dallas"]);
    base.current = 1;
    base.players[1]!.bot = "roamer";
    const { state, ticket } = withOffer(base, "Dallas", "Houston");
    const { id } = ticket;
    scripted.action = { type: "claim", player: "p1", train: 0, ticket: id };
    const { store } = resuming(state);
    store.getState().select({ kind: "ticket", ticket: id });
    store.getState().botStep();
    expect(store.getState().game!.players[1]!.trains[0]!.tickets).toHaveLength(
      1,
    );
    expect(store.getState().selection).toBeNull();
  });

  it("drops a carried ticket when another train is picked", () => {
    const base = inTurn(["Dallas", "Chicago"]);
    base.players[0]!.trains.push(structuredClone(base.players[0]!.trains[0]!));
    const { state, ticket } = withOffer(base, "Dallas", "Houston");
    const { store } = resuming(state);
    store.getState().select({ kind: "ticket", ticket: ticket.id });
    store.getState().selectTrain(1);
    expect(store.getState().selection).not.toBeNull();
    store
      .getState()
      .act({ type: "claim", player: "p0", train: 1, ticket: ticket.id });
    store.getState().selectTrain(0);
    expect(store.getState()).toMatchObject({ selection: null, train: 0 });
  });

  it("starts each person's turn with nothing selected", () => {
    const { store } = resuming(inTurn(["Dallas", "Chicago"]));
    store.getState().select({ kind: "city", city: "Houston" });
    store.getState().chooseRoute("cheapest");
    store.getState().act({ type: "endTurn", player: "p0" });
    expect(store.getState()).toMatchObject({
      selection: null,
      train: 0,
      routeChoice: "fastest",
      going: false,
    });
  });
});

describe("tapping track", () => {
  it("selects the far end of built track, as a place to ride to", () => {
    const { store } = resuming(
      inTurn(["Dallas", "Chicago"], {
        own: [
          [
            ["Dallas", "Houston"],
            ["Houston", "New Orleans"],
          ],
        ],
      }),
    );
    const tapped = trackId("Houston", "New Orleans");
    store.getState().select({ kind: "track", track: tapped });
    expect(store.getState().selection).toStrictEqual({
      kind: "city",
      city: "New Orleans",
    });
    store.getState().select({ kind: "track", track: DALLAS_HOUSTON });
    expect(store.getState().selection).toStrictEqual({
      kind: "city",
      city: "Houston",
    });
  });

  it("keeps unbuilt track selected until it is built", () => {
    const { store } = resuming(inTurn(["Dallas", "Chicago"]));
    const selection = { kind: "track", track: DALLAS_HOUSTON } as const;
    store.getState().select(selection);
    expect(store.getState().selection).toStrictEqual(selection);
    store
      .getState()
      .act({ type: "build", player: "p0", track: DALLAS_HOUSTON });
    expect(store.getState().selection).toBeNull();
  });
});

describe("flags", () => {
  const start = () =>
    withOffer(inTurn(["Dallas", "Chicago"]), "Dallas", "Houston");

  it("survive a reload, and belong to one seat", () => {
    const { state, ticket } = start();
    const { store, storage } = resuming(state);
    store.getState().flag(ticket.id);
    expect(open(storage).getState().flags).toStrictEqual([ticket.id, null]);
    store.getState().act({ type: "endTurn", player: "p0" });
    store.getState().flag(ticket.id);
    store.getState().flag(null);
    expect(store.getState().flags).toStrictEqual([ticket.id, null]);
  });

  it("come down when anyone claims the ticket", () => {
    const { state, ticket } = start();
    const { store, storage } = resuming(state);
    store.getState().flag(ticket.id);
    store
      .getState()
      .act({ type: "claim", player: "p0", train: 0, ticket: ticket.id });
    expect(store.getState().flags).toStrictEqual([null, null]);
    expect(open(storage).getState().flags).toStrictEqual([null, null]);
  });
});

describe("sheets", () => {
  it("close when the next person's turn begins", () => {
    const { store } = resuming(inTurn(["Dallas", "Chicago"]));
    store.getState().openSheet("tickets");
    store.getState().act({ type: "endTurn", player: "p0" });
    expect(store.getState().sheet).toBeNull();
  });

  it("stay open while a bot plays, except the workshop", () => {
    const state = inTurn(["Dallas", "Chicago"]);
    state.players[1]!.bot = "roamer";
    const { store } = resuming(state);
    store.getState().openSheet("info");
    store.getState().act({ type: "endTurn", player: "p0" });
    expect(store.getState().sheet).toBe("info");
    const other = resuming(state).store;
    other.getState().openSheet("workshop");
    other.getState().act({ type: "endTurn", player: "p0" });
    expect(other.getState().sheet).toBeNull();
  });

  it("stay open for one person when their own turn comes round", () => {
    const game = inTurn(["Dallas", "Chicago"]);
    game.players[1]!.bot = "roamer";
    const { store } = resuming(game);
    store.getState().act({ type: "endTurn", player: "p0" });
    store.getState().openSheet("tickets");
    store.getState().skipBots();
    expect(store.getState().game!.current).toBe(0);
    expect(store.getState().sheet).toBe("tickets");
  });

  it("are closed after a trip to the menu", () => {
    const { store } = resuming(inTurn(["Dallas", "Chicago"]));
    store.getState().openSheet("info");
    store.getState().leave();
    store.getState().resume();
    expect(store.getState().sheet).toBeNull();
  });

  it("close the workshop after buying, which happens once a turn", () => {
    const { store } = resuming(inTurn(["Dallas", "Chicago"]));
    store.getState().openSheet("workshop");
    store
      .getState()
      .act({ type: "upgrade", player: "p0", train: 0, upgrade: "crew" });
    expect(store.getState().sheet).toBeNull();
  });

  it("show the final score at the end, and after a reload", () => {
    const state = inTurn(["Dallas", "Chicago"], { round: 20 });
    state.finalRound = 20;
    state.current = 1;
    const { store, storage } = resuming(state);
    store.getState().act({ type: "endTurn", player: "p1" });
    expect(store.getState().game!.phase.kind).toBe("gameOver");
    expect(store.getState().sheet).toBe("score");
    expect(open(storage).getState().sheet).toBe("score");
  });
});

describe("Go", () => {
  const trainOf = (store: ReturnType<typeof open>) =>
    store.getState().game!.players[0]!.trains[0]!;

  /** Presses Go and lets it run out. */
  function go(store: ReturnType<typeof open>) {
    store.getState().startGo();
    let steps = 0;
    while (store.getState().going) {
      store.getState().goStep();
      expect(++steps).toBeLessThan(20);
    }
  }

  it("rides on until the moves run out", () => {
    const { store } = resuming(
      inTurn(["Dallas", "Chicago"], {
        own: [
          [
            ["Dallas", "Houston"],
            ["Houston", "New Orleans"],
            ["New Orleans", "Mobile"],
          ],
        ],
      }),
    );
    store.getState().select({ kind: "city", city: "Mobile" });
    go(store);
    expect(trainOf(store)).toMatchObject({
      position: { at: "city", city: "New Orleans" },
      movesLeft: 0,
    });
  });

  it("stops at unbuilt track without building it", () => {
    const { store } = resuming(
      inTurn(["Dallas", "Chicago"], { own: [[["Dallas", "Houston"]]] }),
    );
    store.getState().select({ kind: "city", city: "New Orleans" });
    store.getState().chooseRoute("cheapest");
    go(store);
    expect(trainOf(store).position).toStrictEqual({
      at: "city",
      city: "Houston",
    });
    expect(Object.keys(store.getState().game!.owners)).toHaveLength(1);
  });

  it("stops at the pickup, and will not leave without the ticket", () => {
    const { state, ticket } = withOffer(
      inTurn(["Dallas", "Chicago"], {
        own: [
          [
            ["Dallas", "Houston"],
            ["Houston", "New Orleans"],
          ],
        ],
      }),
      "Houston",
      "New Orleans",
    );
    const { store } = resuming(state);
    store.getState().select({ kind: "ticket", ticket: ticket.id });
    go(store);
    go(store);
    expect(trainOf(store)).toMatchObject({
      position: { at: "city", city: "Houston" },
      movesLeft: 3,
      tickets: [],
    });
    store
      .getState()
      .act({ type: "claim", player: "p0", train: 0, ticket: ticket.id });
    go(store);
    expect(store.getState().game!.players[0]!.delivered).toBe(1);
    expect(store.getState().selection).toBeNull();
  });

  it("stops at a toll it cannot pay", () => {
    const { store } = resuming(
      inTurn(["Dallas", "Chicago"], {
        cash: [100],
        own: [
          [],
          [
            ["Dallas", "Houston"],
            ["Houston", "New Orleans"],
          ],
        ],
      }),
    );
    store.getState().select({ kind: "city", city: "New Orleans" });
    go(store);
    expect(trainOf(store).position).toStrictEqual({
      at: "city",
      city: "Houston",
    });
    expect(store.getState().game!.players[0]!.cash).toBe(0);
  });
});

describe("bots", () => {
  it("never act for a person, or after the end", () => {
    const { store } = resuming(inTurn(["Dallas", "Chicago"]));
    const before = store.getState().game;
    store.getState().botStep();
    store.getState().skipBots();
    expect(store.getState().game).toBe(before);

    const over = inTurn(["Dallas", "Chicago"]);
    over.players[0]!.bot = "roamer";
    over.phase = { kind: "gameOver", winners: ["p0"] };
    const ended = resuming(over).store;
    ended.getState().botStep();
    ended.getState().skipBots();
    expect(ended.getState().game).toStrictEqual(over);
  });

  it("do not let a person act for them", () => {
    const state = inTurn(["Dallas", "Chicago"]);
    state.players[0]!.bot = "roamer";
    const { store } = resuming(state);
    expect(store.getState().act({ type: "endTurn", player: "p0" })).toBe(false);
    expect(store.getState().game!.current).toBe(0);
  });

  it("are not driven by a person's ride", () => {
    const state = inTurn(["Dallas", "Chicago"], {
      own: [[["Dallas", "Houston"]]],
    });
    state.players[0]!.bot = "roamer";
    const { store } = resuming(state);
    store.getState().select({ kind: "city", city: "Houston" });
    store.getState().startGo();
    expect(store.getState().going).toBe(false);
  });

  it("play on to the next person when skipped", () => {
    const store = open();
    store.getState().newGame([BOT, { ...BOT, bot: "homebody" }, ANN]);
    store.getState().skipBots();
    expect(store.getState().game).toMatchObject({
      current: 2,
      phase: { kind: "chooseHome" },
    });
  });
});

describe("full games", () => {
  type Store = ReturnType<typeof open>;

  /** People here decide like bots, but act through the store. */
  function personStep(store: Store, minds: BotMemory[]): void {
    const game = store.getState().game!;
    const { action, memory } = decide(game, minds[game.current]!);
    minds[game.current] = memory;
    if (!store.getState().act(action))
      throw new Error(`Refused: ${store.getState().notice}`);
  }

  function play(players: PlayerSetup[], reload: boolean): GameState {
    const storage = memoryStorage();
    let store = open(storage);
    store.getState().newGame(players);
    const minds = newMemories(9, players.length);
    for (;;) {
      if (reload) store = open(storage);
      const game = store.getState().game!;
      if (game.phase.kind === "gameOver") return game;
      if (isBotTurn(game)) store.getState().botStep();
      else personStep(store, minds);
      if (store.getState().game === game) throw new Error("The game is stuck");
    }
  }

  it.each<[string, PlayerSetup[]]>([
    ["two people", [ANN, BO]],
    ["a person and a bot", [ANN, BOT]],
    ["a person and three bots", [BOT, ANN, BOT, BOT]],
  ])(
    "%s end the same with a reload after every action",
    (_who, players) => {
      const final = play(players, true);
      expect(final).toStrictEqual(play(players, false));
      expect(final.players.every((p) => p.delivered > 0)).toBe(true);
    },
    30_000,
  );
});
