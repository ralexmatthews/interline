import { describe, expect, it } from "vitest";
import { spotAt } from "../data/highwayMap.ts";
import { waysBetween, type PlayerSetup } from "../engine/index.ts";
import { soldOut } from "../engine/testUtils.ts";
import { SAVE_KEY } from "./save.ts";
import { createGameStore } from "./store.ts";
import { isBotTurn } from "./table.ts";
import { memoryStorage } from "./testStorage.ts";

const person = (name: string): PlayerSetup => ({ name, bot: null });
const bot = (name: string): PlayerSetup => ({ name, bot: "networker" });

function start(players = [person("Ann"), person("Bo")]) {
  const storage = memoryStorage();
  // With this seed, player 0 goes first.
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

/** Player 0 has a delivery behind them, so they can buy. */
function onRoad(players?: PlayerSetup[]) {
  const table = start(players);
  const { act } = table.get();
  act({ type: "chooseStart", player: "p0", city: "Denver" });
  if (!isBotTurn(table.get().game!))
    act({ type: "chooseStart", player: "p1", city: "Miami" });
  table.get().skipBots();
  const { game } = table.get();
  const ready = { ...game!.players[0]!, delivered: 1 };
  table.set({ game: { ...game!, players: game!.players.with(0, ready) } });
  return table;
}

const toKansasCity = waysBetween("Denver", "Kansas City")[0]!.path;
const sleepHere = ({ get }: ReturnType<typeof start>) => {
  const { game, act } = get();
  const { id, at } = game!.players[game!.current]!;
  const [highway] = spotAt(at!).highways;
  return act({ type: "endDay", player: id, highway: highway! });
};

/** Puts player 0's first job one dot from its city, with a route there. */
function nearlyThere() {
  const table = onRoad();
  const { game } = table.get();
  const job = { from: "Boise", to: "Kansas City", pay: 90_000 };
  const before = toKansasCity.at(-2)!;
  table.set({
    game: {
      ...game!,
      players: game!.players.map((p, i) =>
        i === 0 ? { ...p, at: before, job, delivered: 0 } : p,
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

  it("can be deleted from the menu, and stays gone", () => {
    const { get, reopen, storage } = onRoad();
    get().leave();
    get().erase();
    expect(get()).toMatchObject({ screen: "menu", game: null });
    get().resume();
    expect(get().screen).toBe("menu");
    expect(reopen()).toMatchObject({ screen: "menu", game: null });

    storage.setItem(SAVE_KEY, "not a game");
    const other = createGameStore({ storage, newSeed: () => 7 });
    expect(other.getState().refused).not.toBeNull();
    other.getState().erase();
    expect(other.getState().refused).toBeNull();
    expect(reopen().refused).toBeNull();
  });
});

describe("big news", () => {
  const LAST = "I-70";
  /** One highway is left, and player 0 stands on it. */
  function almostSoldOut(players?: PlayerSetup[]) {
    const table = onRoad(players);
    const owners = soldOut();
    delete owners[LAST];
    table.set({ game: { ...table.get().game!, owners } });
    return table;
  }

  it("is there to see until it closes, while the game goes on", () => {
    const table = almostSoldOut([person("Ann"), bot("Mabel")]);
    const { get } = table;
    get().act({ type: "buyHighway", player: "p0", highway: LAST });
    expect(get().news).toEqual([{ kind: "soldOut" }]);
    sleepHere(table);
    get().skipBots();
    expect(get().game!.current).toBe(0);
    expect(get().news[0]).toEqual({ kind: "soldOut" });
    while (get().news.length > 0) get().nextNews();
  });

  it("tells of a run, even one that was skipped past", () => {
    const { get, set } = almostSoldOut([person("Ann"), bot("Mabel")]);
    const game = get().game!;
    const rich = { ...game.players[1]!, at: "New York", cash: 900_000 };
    set({
      game: {
        ...game,
        owners: { ...game.owners, [LAST]: "p1" },
        players: game.players.with(1, rich),
      },
    });
    sleepHere({ get } as ReturnType<typeof start>);
    get().skipBots();
    expect(get().news).toEqual([
      { kind: "runStarted", player: "p1", to: "Los Angeles" },
    ]);
    expect(get().game!.current).toBe(0);
  });
});

describe("driving a route", () => {
  it("goes as far as today allows and keeps the rest", () => {
    const { get } = onRoad();
    get().addLeg(toKansasCity);
    get().startGo();
    let steps = 0;
    while (get().going && steps < 50) {
      get().step();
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
    get().step();
    get().select(null);
    get().step();
    expect(get().game!.players[0]!.at).toBe(toKansasCity[0]);
  });

  it("stops on delivery, for the next job", () => {
    const { get } = nearlyThere();
    get().startGo();
    get().step();
    expect(get()).toMatchObject({ going: false, sheet: null });
    expect(get().floats.at(-1)!.text).toBe("+$90,000");
    get().act({ type: "buyHighway", player: "p0", highway: "I-70" });
    expect(get().game!.owners).toEqual({ "I-70": "p0" });
    expect(get().game!.phase).toMatchObject({ left: 0, bought: true });
  });

  it("buys on the way where that was planned, delivery or not", () => {
    for (const table of [nearlyThere(), onRoad()]) {
      const { get } = table;
      if (get().plans[0]!.length === 0) get().addLeg(toKansasCity.slice(0, 3));
      const index = get().plans[0]!.length - 1;
      get().toggleBuy(index, "I-70");
      get().startGo();
      for (let i = 0; i < 9 && get().going; i++) get().step();
      expect(get().game!.owners).toEqual({ "I-70": "p0" });
      expect(get()).toMatchObject({ going: false, game: { current: 0 } });
    }
  });

  it("forgets a planned purchase once it is sold", () => {
    const { get } = onRoad();
    get().addLeg(toKansasCity);
    get().toggleBuy(3, "I-70");
    expect(get().plans[0]![3]).toMatchObject({ sleep: true, buy: "I-70" });
    get().act({ type: "buyHighway", player: "p0", highway: "I-70" });
    expect(get().plans[0]![3]).toEqual({ spot: toKansasCity[3] });
  });

  it("says why a planned purchase did not happen", () => {
    const table = onRoad();
    const { get, set } = table;
    get().addLeg(toKansasCity.slice(0, 3));
    get().toggleBuy(2, "I-70");
    const game = get().game!;
    const poor = { ...game.players[0]!, cash: 5 };
    set({ game: { ...game, players: game.players.with(0, poor) } });
    get().startGo();
    for (let i = 0; i < 9 && get().going; i++) get().step();
    expect(get().notice).toMatch(/You need/);
    expect(get().game!.owners).toEqual({});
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

describe("going somewhere without a route", () => {
  const finish = ({ get }: ReturnType<typeof start>) => {
    for (let i = 0; i < 50 && get().going; i++) get().step();
  };

  it("drives there at once", () => {
    const table = onRoad();
    table.get().driveTo(toKansasCity.slice(0, 5));
    expect(table.get().going).toBe(true);
    finish(table);
    expect(table.get().game!.players[0]!.at).toBe(toKansasCity[4]);
    expect(table.get().plans[0]).toEqual([]);
  });

  it("takes the place of a route, and keeps what is too far for today", () => {
    const table = onRoad();
    const { get } = table;
    get().addLeg([spotAt("Denver").next.find((id) => id !== toKansasCity[0])!]);
    get().driveTo(toKansasCity);
    finish(table);
    expect(get().game!.players[0]!.at).toBe(toKansasCity[7]);
    expect(get().plans[0]!.map(({ spot }) => spot)).toEqual(
      toKansasCity.slice(8),
    );
  });
});

describe("planning a route", () => {
  it("goes on until it is done, the truck sets off or the day ends", () => {
    const table = onRoad();
    const { get } = table;
    get().setPlanning(true);
    get().addLeg(toKansasCity.slice(0, 5));
    get().addLeg(toKansasCity.slice(5));
    get().select({ kind: "spot", spot: "Denver" });
    expect(get()).toMatchObject({ planning: true, going: false });
    get().setPlanning(false);
    expect(get()).toMatchObject({ planning: false, selection: null });
    expect(get().plans[0]).toHaveLength(toKansasCity.length);
    get().setPlanning(true);
    get().startGo();
    expect(get().planning).toBe(false);
    get().setPlanning(true);
    sleepHere(table);
    expect(get().planning).toBe(false);
  });
});

it("takes nothing by only looking at where a job goes", () => {
  const { get } = onRoad();
  const { from, to } = get().game!.jobs.Denver!;
  const { game } = get();
  get().select({ kind: "trip", from, to });
  expect(get().game).toBe(game);
  get().act({ type: "pickUp", player: "p0" });
  expect(get().game!.players[0]!.job).toMatchObject({ from, to });
});

it("shows both ends of a job once it is taken, until the next tap", () => {
  const { get } = onRoad();
  const { to } = get().game!.jobs.Denver!;
  get().openSheet("jobs");
  get().act({ type: "pickUp", player: "p0" });
  expect(get()).toMatchObject({
    selection: { kind: "trip", from: "Denver", to },
    sheet: null,
  });
  get().select(null);
  expect(get().selection).toBeNull();
});

describe("auto drive", () => {
  const path = waysBetween("Denver", "St. Louis")[0]!.path;
  const drive = ({ get }: ReturnType<typeof start>) => {
    for (let i = 0; i < 50 && get().going; i++) get().step();
    expect(get().going).toBe(false);
  };
  const withBots = () => {
    const table = onRoad([person("Ann"), bot("Mabel")]);
    table.get().addLeg(path);
    table.get().setAuto(0, true);
    return table;
  };
  const truck = ({ get }: ReturnType<typeof start>) =>
    get().game!.players[0]!.at;

  it("waits for Drive when switched on, then ends the day by itself", () => {
    const table = withBots();
    expect(table.get().going).toBe(false);
    table.get().startGo();
    drive(table);
    expect(table.get().game).toMatchObject({ current: 1, day: 1 });
    expect(truck(table)).toBe(path[7]);
  });

  it("plays each turn until the route is done, then hands over", () => {
    const table = withBots();
    const { get } = table;
    get().startGo();
    drive(table);
    get().skipBots();
    expect(get()).toMatchObject({ going: true, game: { current: 0, day: 2 } });
    drive(table);
    get().skipBots();
    drive(table);
    expect(truck(table)).toBe("St. Louis");
    expect(get().game).toMatchObject({ current: 0, day: 3 });
    // The next route waits too.
    get().addLeg(waysBetween("St. Louis", "Indianapolis")[0]!.path);
    expect(get().going).toBe(false);
  });

  it("sleeps early where that was planned", () => {
    const table = withBots();
    table.get().toggleSleep(3);
    table.get().startGo();
    drive(table);
    expect(truck(table)).toBe(path[3]);
    expect(table.get().game!.current).toBe(1);
  });

  it("can be stopped for the day, or switched off while others play", () => {
    const table = withBots();
    const { get } = table;
    get().startGo();
    drive(table);
    get().skipBots();
    get().step();
    get().select(null);
    expect(truck(table)).toBe(path[8]);
    expect(get()).toMatchObject({ going: false, auto: [true, false] });
    sleepHere(table);
    get().setAuto(0, false);
    get().skipBots();
    expect(get()).toMatchObject({ going: false, game: { current: 0 } });
  });

  it("buys where that was planned, sleeps there and goes on", () => {
    const table = withBots();
    const { get } = table;
    get().toggleBuy(4, "I-70");
    get().startGo();
    drive(table);
    expect(get().game!.owners["I-70"]).toBe("p0");
    expect(get().game!.current).toBe(1);
    expect(truck(table)).toBe(path[4]);
    get().skipBots();
    expect(get().going).toBe(true);
  });

  it("never buys anything else", () => {
    const table = withBots();
    table.get().startGo();
    drive(table);
    expect(Object.values(table.get().game!.owners)).not.toContain("p0");
  });

  it("stops for the next job after a delivery on the way", () => {
    const table = nearlyThere();
    const { get } = table;
    get().addLeg([spotAt("Kansas City").next[0]!]);
    get().setAuto(0, true);
    get().startGo();
    drive(table);
    expect(truck(table)).toBe("Kansas City");
    expect(get().game!.current).toBe(0);
  });

  it("leaves it to the player which rival to pay", () => {
    const table = withBots();
    const { get, set } = table;
    table.get().toggleSleep(path.indexOf("Kansas City"));
    const owners = Object.fromEntries(
      spotAt("Kansas City").highways.map((id, i) => [id, `p${1 + (i % 2)}`]),
    );
    const game = get().game!;
    const at = path[path.indexOf("Kansas City") - 1]!;
    set({
      game: {
        ...game,
        owners,
        players: game.players.with(0, { ...game.players[0]!, at }),
      },
      plans: [get().plans[0]!.slice(path.indexOf("Kansas City")), []],
    });
    get().startGo();
    drive(table);
    expect(truck(table)).toBe("Kansas City");
    expect(get().game!.current).toBe(0);
  });

  it("is saved, and is off in saves from before it existed", () => {
    const table = withBots();
    expect(table.reopen().auto).toEqual([true, false]);
    const save = JSON.parse(table.storage.getItem(SAVE_KEY)!);
    delete save.auto;
    table.storage.setItem(SAVE_KEY, JSON.stringify(save));
    expect(table.reopen()).toMatchObject({ auto: [false, false] });
    expect(table.reopen().game).not.toBeNull();
  });
});

describe("bots", () => {
  it("play one step at a time, or all at once", () => {
    const table = onRoad([person("Ann"), bot("Mabel"), bot("Gus")]);
    sleepHere(table);
    const { get } = table;
    expect(isBotTurn(get().game!)).toBe(true);
    const before = get().game;
    get().step();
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
