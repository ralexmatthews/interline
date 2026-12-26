import { describe, expect, it } from "vitest";
import { spotAt } from "../data/highwayMap.ts";
import { waysBetween, type PlayerSetup } from "../engine/index.ts";
import { SAVE_KEY } from "./save.ts";
import { createGameStore, isBotTurn } from "./store.ts";
import { memoryStorage } from "./testStorage.ts";

const person = (name: string): PlayerSetup => ({ name, bot: null });
const bot = (name: string): PlayerSetup => ({ name, bot: "networker" });

function start(players = [person("Ann"), person("Bo")]) {
  const storage = memoryStorage();
  const options = { storage, newSeed: () => 7 };
  const store = createGameStore(options);
  store.getState().newGame(players);
  return {
    get: store.getState,
    storage,
    set: store.setState,
    reopen: () => createGameStore(options).getState(),
  };
}

function onRoad(players?: PlayerSetup[]) {
  const table = start(players);
  const { act } = table.get();
  act({ type: "chooseStart", player: "p0", city: "Denver" });
  if (!isBotTurn(table.get().game!))
    act({ type: "chooseStart", player: "p1", city: "Miami" });
  table.get().skipBots();
  return table;
}

const toKansasCity = waysBetween("Denver", "Kansas City")[0]!.path;
const sleepHere = ({ get }: ReturnType<typeof start>) => {
  const { game, act } = get();
  const { id, at } = game!.players[game!.current]!;
  const [highway] = spotAt(at!).highways;
  return act({ type: "endDay", player: id, highway: highway! });
};

/** Puts player 0's job one dot from its city, with a route there. */
function nearlyThere() {
  const table = onRoad();
  const { game } = table.get();
  const job = { from: "Boise", to: "Kansas City", pay: 90_000 };
  const before = toKansasCity.at(-2)!;
  table.set({
    game: {
      ...game!,
      players: game!.players.map((p, i) =>
        i === 0 ? { ...p, at: before, job } : p,
      ),
    },
  });
  table.get().addLeg(["Kansas City"]);
  return table;
}

describe("a game", () => {
  it("is saved after every action, and comes back whole", () => {
    const table = onRoad();
    table.get().addLeg(toKansasCity);
    const { game, plans, log } = table.get();
    expect(table.reopen()).toMatchObject({ screen: "game", game, plans, log });
  });

  it("refuses what the rules do not allow, and says why", () => {
    const { get, storage } = onRoad();
    const saved = storage.getItem(SAVE_KEY);
    const before = get().game;
    expect(get().act({ type: "startRun", player: "p0" })).toBe(false);
    expect(get().notice).toMatch(/sold/);
    expect(get().game).toBe(before);
    expect(storage.getItem(SAVE_KEY)).toBe(saved);
  });

  it("can be left and picked up again", () => {
    const { get } = onRoad();
    get().leave();
    expect(get().screen).toBe("menu");
    get().resume();
    expect(get().screen).toBe("game");
  });
});

describe("driving a route", () => {
  it("goes as far as today allows and keeps the rest", () => {
    const { get } = onRoad();
    get().addLeg(toKansasCity);
    get().startGo();
    let steps = 0;
    while (get().going && steps < 50) {
      get().goStep();
      steps++;
    }
    expect(steps).toBe(8);
    expect(get().game!.players[0]!.at).toBe(toKansasCity[7]);
    expect(get().plans[0]!.map(({ spot }) => spot)).toEqual(
      toKansasCity.slice(8),
    );
  });

  it("stops at once when asked", () => {
    const { get } = onRoad();
    get().addLeg(toKansasCity);
    get().startGo();
    get().goStep();
    get().select(null);
    get().goStep();
    expect(get().game!.players[0]!.at).toBe(toKansasCity[0]);
  });

  it("opens the shop on delivery, and closes it after buying", () => {
    const { get } = nearlyThere();
    get().startGo();
    get().goStep();
    expect(get()).toMatchObject({ going: false, sheet: "shop" });
    expect(get().floats.at(-1)!.text).toBe("+$90,000");
    get().act({ type: "buyHighway", player: "p0", highway: "I-80" });
    expect(get().sheet).toBeNull();
    expect(get().game!.owners).toEqual({ "I-80": "p0" });
  });

  it("keeps each person's route while others play", () => {
    const table = onRoad();
    table.get().addLeg(toKansasCity);
    sleepHere(table);
    expect(table.get().game!.current).toBe(1);
    table.get().addLeg(waysBetween("Miami", "Jacksonville")[0]!.path);
    sleepHere(table);
    expect(table.get().plans.map((plan) => plan.at(-1)!.spot)).toEqual([
      "Kansas City",
      "Jacksonville",
    ]);
  });

  it("drops the route if the truck goes another way", () => {
    const { get } = onRoad();
    get().addLeg(toKansasCity);
    const other = spotAt("Denver").next.find((id) => id !== toKansasCity[0])!;
    get().act({ type: "drive", player: "p0", to: other });
    expect(get().plans[0]).toEqual([]);
  });
});

describe("bots", () => {
  it("play one step at a time, or all at once", () => {
    const table = onRoad([person("Ann"), bot("Mabel"), bot("Gus")]);
    sleepHere(table);
    const { get } = table;
    expect(isBotTurn(get().game!)).toBe(true);
    const before = get().game;
    get().botStep();
    expect(get().game).not.toBe(before);
    get().skipBots();
    expect(get().game).toMatchObject({ current: 0, day: 2 });
  });

  it("cannot be played by a person", () => {
    const table = onRoad([person("Ann"), bot("Mabel")]);
    sleepHere(table);
    const before = table.get().game;
    table.get().addLeg(toKansasCity);
    expect(sleepHere(table)).toBe(false);
    expect(table.get().game).toBe(before);
    expect(table.get().plans[1]).toEqual([]);
  });

  it("finish a game by themselves and show the score", () => {
    const { get, reopen } = start([bot("Mabel"), bot("Gus"), bot("Pearl")]);
    get().skipBots();
    expect(get().game!.phase.kind).toBe("gameOver");
    expect(get().sheet).toBe("score");
    expect(reopen().sheet).toBe("score");
  }, 20_000);
});
