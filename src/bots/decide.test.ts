import { afterEach, describe, expect, it, vi } from "vitest";
import type { Cargo, CityId } from "../data/railMap.ts";
import {
  allSettled,
  boardOf,
  connectedRegions,
  createGame,
  legalActions,
  newTrain,
  scoreOf,
  type Action,
  type GameState,
  type Upgrade,
} from "../engine/index.ts";
import { deepFreeze, inTurn, must, trackId } from "../engine/testUtils.ts";
import { endingStop, extraBuild, givesAwayTheWin } from "./builds.ts";
import { decide, newMemories, newMemory, type BotMemory } from "./decide.ts";
import { pickHome, pickStarter } from "./opening.ts";
import { MAX_ROUNDS } from "./play.ts";
import type * as Regions from "./regions.ts";
import { STYLES, type BotStyle } from "./styles.ts";

/** Lets a test leave nothing worth building for its own sake. */
const reward = vi.hoisted(() => ({ off: false }));
vi.mock("./regions.ts", async (importOriginal) => {
  const real = await importOriginal<typeof Regions>();
  return {
    ...real,
    rewardWorth: (...args: Parameters<typeof real.rewardWorth>) =>
      reward.off ? 0 : real.rewardWorth(...args),
  };
});
afterEach(() => {
  reward.off = false;
});

type Pair = [CityId, CityId];

const styles = Object.keys(STYLES) as BotStyle[];
const homes = ["Kansas City", "Dallas"];

/** One track short of the spike, which takes 15 tracks. */
const NEARLY_SETTLED: Pair[] = [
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
];
const lastTrack = trackId("Memphis", "Jackson");

const upgrade = (kind: string) => ({ type: "upgrade", upgrade: kind });

const TO_CHICAGO: Pair[] = [
  ["Kansas City", "St. Louis"],
  ["St. Louis", "Chicago"],
];

/** Player 0's turn, with a bot in every seat. Two slots fill no other order. */
function scene(
  options: Parameters<typeof inTurn>[1] & {
    home?: CityId;
    style?: BotStyle;
    held?: Cargo[];
    wants?: Record<CityId, [Cargo, number]>;
  } = {},
): GameState {
  const state = inTurn([options.home ?? homes[0]!, homes[1]!], options);
  state.players[0]!.trains[0]!.cargo = options.held ?? [];
  for (const player of state.players) player.bot = options.style ?? "roamer";
  for (const { id, makes } of boardOf(state).cities.values())
    state.orders[id] = {
      cargo: makes === "oil" ? "grain" : "oil",
      loads: 3,
      since: 1,
    };
  for (const [city, [cargo, loads]] of Object.entries(options.wants ?? {}))
    state.orders[city] = { cargo, loads, since: 1 };
  return state;
}

/** Everything the current player does, up to the end of the turn. */
function playTurn(start: GameState, from: BotMemory = newMemory(1)) {
  let state = start;
  let memory = from;
  const actions: Action[] = [];
  while (state.phase.kind === "turn" && state.current === start.current) {
    const decision = decide(state, memory);
    actions.push(decision.action);
    state = must(state, decision.action);
    memory = decision.memory;
    expect(actions.length).toBeLessThan(60);
  }
  return { state, memory, actions };
}

/** To the end, or through round `last`. */
function playBots(players: BotStyle[], seed: number, last = MAX_ROUNDS) {
  let state = createGame({
    seed,
    players: players.map((bot, i) => ({ name: `P${i}`, bot })),
  });
  const memories = players.map((_, i) => newMemory(seed + i));
  const illegal: Action[] = [];
  while (state.phase.kind !== "gameOver" && state.round <= last) {
    const seat = state.current;
    const { action, memory } = decide(state, memories[seat]!);
    const wanted = JSON.stringify(action, Object.keys(action).toSorted());
    const isLegal = legalActions(state).some(
      (a) => JSON.stringify(a, Object.keys(a).toSorted()) === wanted,
    );
    if (!isLegal) illegal.push(action);
    state = must(state, action);
    memories[seat] = memory;
  }
  return { state, illegal };
}

describe("full bot games", () => {
  it.each(
    styles.flatMap((style) =>
      [2, 3, 4, 5, 6].map((players) => ({ style, players })),
    ),
  )(
    "$style with $players players makes only legal moves",
    (table) => {
      const { style, players } = table;
      const { state, illegal } = playBots(
        Array.from({ length: players }, () => style),
        players,
        // Big games are long. play.test.ts finishes mixed ones.
        players >= 5 ? 12 : MAX_ROUNDS,
      );
      expect(illegal).toStrictEqual([]);
      expect(state.round).toBeLessThan(MAX_ROUNDS);
      for (const { ledger } of state.players)
        expect(ledger.deliveries).toBeGreaterThan(0);
    },
    30_000,
  );
});

describe("decide", () => {
  /** States and memories from the middle of a real game. */
  function* midGame() {
    let state = createGame({
      seed: 5,
      players: styles.slice(0, 3).map((bot) => ({ name: bot, bot })),
    });
    const memories = state.players.map((_, i) => newMemory(i));
    while (state.round < 9) {
      const seat = state.current;
      yield { state, memory: memories[seat]! };
      const { action, memory } = decide(state, memories[seat]!);
      state = must(state, action);
      memories[seat] = memory;
    }
  }

  it("depends only on the state and memory, and changes neither", () => {
    for (const { state, memory } of midGame()) {
      const before = JSON.stringify([state, memory]);
      const first = decide(state, memory);
      expect(JSON.stringify([state, memory])).toBe(before);
      const [savedState, savedMemory] = JSON.parse(before) as [
        GameState,
        BotMemory,
      ];
      expect(decide(savedState, savedMemory)).toStrictEqual(first);
      expect(JSON.parse(JSON.stringify(first.memory))).toStrictEqual(
        first.memory,
      );
    }
  });

  it("copes with memory that is fresh or the wrong length", () => {
    const { rng } = newMemory(9);
    for (const { state } of midGame()) {
      if (state.phase.kind !== "turn") continue;
      const trains = state.players[state.current]!.trains.length;
      for (const targets of [[], ["Chicago", null, "Dallas"]]) {
        const { action, memory } = decide(state, { rng, targets });
        expect(legalActions(state)).toContainEqual(action);
        expect(memory.targets).toHaveLength(trains);
      }
    }
  });

  it("never writes to the state or memory it is given", () => {
    for (const { state, memory } of midGame())
      expect(() => decide(deepFreeze(state), deepFreeze(memory))).not.toThrow();
  });

  it.each(["Atlantis", "constructor", "Boston"])(
    "forgets a remembered target that is not on the board: %s",
    (target) => {
      const own: Pair[][] = [[["Kansas City", "St. Louis"]]];
      const state = scene({ own, cash: [500] });
      const { rng } = newMemory(1);
      const run = (targets: BotMemory["targets"]) =>
        decide(state, { rng, targets });
      expect(run([target])).toStrictEqual(run([null]));
    },
  );

  it.each([null, "goober", "constructor"])(
    "plays as a roamer when the style is %s",
    (bot) => {
      const next = (state: GameState) => {
        state.players[0]!.bot = bot;
        return decide(state, newMemory(1)).action;
      };
      // Only a roamer wants speed first.
      expect(next(scene({ cash: [9000] }))).toMatchObject(upgrade("speed"));
    },
  );

  it.each([0.123456789, NaN, 2 ** 53])("refuses the seed %s", (seed) => {
    expect(() => newMemory(seed)).toThrow(RangeError);
  });

  it("refuses to play on after the game", () => {
    const state = scene();
    state.phase = { kind: "gameOver", winners: ["p0"] };
    expect(() => decide(state, newMemory(1))).toThrow("over");
  });

  it("remembers a target, and forgets it once it has acted there", () => {
    const own = [TO_CHICAGO];
    const wants: Record<CityId, [Cargo, number]> = {
      "St. Louis": ["grain", 1],
    };
    const going = decide(scene({ own, cash: [0], wants }), newMemory(1));
    expect(going.action).toMatchObject({
      type: "move",
      track: trackId("Kansas City", "St. Louis"),
    });
    expect(going.memory.targets).toStrictEqual(["Chicago"]);

    const here = scene({ own, cash: [0], wants, home: "Chicago" });
    const loading = decide(here, { rng: 1, targets: ["Chicago"] });
    expect(loading.action).toStrictEqual({
      type: "load",
      player: "p0",
      train: 0,
    });
    expect(loading.memory.targets).toStrictEqual([null]);
  });

  it("does not send both trains for the same load", () => {
    const state = scene({
      own: [TO_CHICAGO],
      cash: [0],
      wants: { "St. Louis": ["grain", 1] },
    });
    // One move short of Chicago, so still heading there.
    state.players[0]!.trains[0]!.movesLeft = 4;
    state.players[0]!.trains.push(newTrain(state.rules, "Kansas City"));
    const { state: after } = playTurn(state);
    const [first, second] = after.players[0]!.trains;
    expect(first!.position).not.toStrictEqual(second!.position);
    expect(second!.position).toStrictEqual({ at: "city", city: "Kansas City" });
  });

  it("does not keep both trains waiting for one load", () => {
    const start = scene({
      own: [[["St. Louis", "Chicago"]]],
      cash: [0],
      home: "St. Louis",
      held: ["logs"],
      wants: { Chicago: ["logs", 2] },
    });
    const second = newTrain(start.rules, "St. Louis");
    second.cargo = ["logs"];
    start.players[0]!.trains.push(second);
    if (start.phase.kind === "turn") start.phase.taken = { "St. Louis": 1 };

    const { state, memory, actions } = playTurn(start);
    expect(memory.targets).toStrictEqual(["St. Louis", null]);
    expect(actions.map((a) => a.type)).toStrictEqual(["endTurn"]);

    // The first is still free to take the load it waited for.
    const next = must(state, { type: "endTurn", player: "p1" });
    expect(playTurn(next, memory).actions.slice(0, 3)).toMatchObject([
      { type: "load", train: 0 },
      { type: "move", train: 0 },
      { type: "deliver", train: 0 },
    ]);
  });

  it("carries on along a track, then acts in the city", () => {
    const state = scene({
      own: [[["St. Louis", "Chicago"]]],
      cash: [0],
      held: ["ore"],
      wants: { Chicago: ["ore", 1] },
    });
    state.players[0]!.trains[0]!.position = {
      at: "track",
      track: trackId("St. Louis", "Chicago"),
      to: "Chicago",
      left: 2,
    };
    const { actions, state: after } = playTurn(state);
    expect(actions[0]).toMatchObject({
      type: "move",
      track: trackId("St. Louis", "Chicago"),
    });
    expect(actions[1]).toMatchObject({ type: "deliver", train: 0 });
    expect(after.players[0]!.delivered).toBe(1);
  });

  /** Player 0's actions but `endTurn`, with everyone else passing. */
  function playTurns(start: GameState, turns: number) {
    let state = start;
    let memory = newMemory(1);
    const actions: Action[][] = [];
    for (let turn = 0; turn < turns; turn++) {
      const played = playTurn(state, memory);
      memory = played.memory;
      actions.push(played.actions.slice(0, -1));
      state = must(played.state, { type: "endTurn", player: "p1" });
    }
    return { state, actions };
  }

  it("loads, then delivers, through whole turns", () => {
    const { state, actions } = playTurns(
      scene({
        own: [[...TO_CHICAGO, ["Kansas City", "Omaha"]]],
        cash: [0],
        home: "Omaha",
        wants: { Chicago: ["logs", 2] },
        // Omaha gives one load and Kansas City the other.
        rules: { cityLoads: 1, capitalLoads: 1, orderPay2: 100 },
      }),
      2,
    );
    const move = (from: CityId, to: CityId) => ({
      type: "move",
      track: trackId(from, to),
    });
    expect(actions[0]).toMatchObject([
      { type: "load" },
      move("Omaha", "Kansas City"),
      { type: "load" },
      move("Kansas City", "St. Louis"),
      move("St. Louis", "Chicago"),
    ]);
    expect(actions[1]!.slice(0, 2)).toMatchObject([
      move("St. Louis", "Chicago"),
      { type: "deliver" },
    ]);
    expect(state.players[0]!.ledger.deliveries).toBeGreaterThanOrEqual(100);
  });

  it("waits for a city to give another load next turn", () => {
    const { actions } = playTurns(
      scene({
        own: [[["St. Louis", "Chicago"]]],
        cash: [0],
        home: "St. Louis",
        wants: { Chicago: ["logs", 2] },
      }),
      2,
    );
    expect(actions[0]!.map((a) => a.type)).toStrictEqual(["load"]);
    expect(actions[1]!.map((a) => a.type).slice(0, 3)).toStrictEqual([
      "load",
      "move",
      "deliver",
    ]);
  });

  it("throws a load away when full and stuck", () => {
    const state = scene({
      own: [TO_CHICAGO],
      cash: [0],
      held: ["ore", "ore"],
      wants: { Chicago: ["logs", 1] },
    });
    const { actions, state: after } = playTurn(state);
    expect(actions[0]).toStrictEqual({
      type: "dump",
      player: "p0",
      train: 0,
      cargo: "ore",
    });
    expect(actions.length).toBeLessThan(20);
    expect(actions.filter((a) => a.type === "dump")).toHaveLength(1);
    expect(after.players[0]!.delivered).toBe(1);
  });

  it("throws away what is wanted least", () => {
    const dumped = (held: Cargo[]) =>
      decide(
        // Two slots fill neither.
        scene({
          cash: [0],
          held,
          wants: { Chicago: ["logs", 3], Milwaukee: ["logs", 3] },
        }),
        newMemory(1),
      ).action;
    expect(dumped(["logs", "ore"])).toMatchObject({ cargo: "ore" });
    expect(dumped(["ore", "logs"])).toMatchObject({ cargo: "ore" });
  });

  it("keeps cargo when a plan exists", () => {
    const { actions } = playTurn(
      scene({
        own: [TO_CHICAGO],
        cash: [0],
        held: ["ore", "grain"],
        wants: { Chicago: ["grain", 1] },
      }),
    );
    expect(actions.map((a) => a.type)).toContain("deliver");
    expect(actions.map((a) => a.type)).not.toContain("dump");
  });

  it("ends the turn when it cannot pay a toll", () => {
    const at = (cash: number) =>
      playTurn(
        scene({
          own: [[], [["Kansas City", "St. Louis"]]],
          cash: [cash],
          held: ["ore"],
          wants: { "St. Louis": ["ore", 1] },
        }),
      ).actions.map((a) => a.type);
    expect(at(99)).toStrictEqual(["endTurn"]);
    expect(at(100).slice(0, 2)).toStrictEqual(["move", "deliver"]);
  });

  it("lets the second train act when the first is stuck", () => {
    const state = scene({
      own: [[["Dallas", "Houston"]]],
      cash: [0],
      held: ["ore"],
      wants: { "St. Louis": ["ore", 1], Houston: ["logs", 1] },
    });
    const second = newTrain(state.rules, "Dallas");
    second.cargo = ["logs"];
    state.players[0]!.trains.push(second);
    expect(playTurn(state).actions.slice(0, 2)).toMatchObject([
      { type: "move", train: 1 },
      { type: "deliver", train: 1 },
    ]);
  });
});

describe("upgrades", () => {
  /** `spent` is what earlier upgrades cost. */
  const bought = ({
    spent = 0,
    ...options
  }: Parameters<typeof scene>[0] & { spent?: number } = {}) => {
    const state = scene({ round: 2, ...options });
    state.players[0]!.ledger.upgrades = spent;
    return playTurn(state).actions.flatMap((a) =>
      a.type === "upgrade" ? [a.upgrade] : [],
    );
  };

  it.each<[BotStyle, Upgrade]>([
    ["roamer", "speed"],
    ["dispatcher", "train"],
    ["hauler", "slot"],
    ["specialist", "crew"],
    ["builder", "crew"],
    ["trader", "slot"],
  ])("starts a %s with the %s", (style, first) => {
    expect(bought({ style, cash: [9000] })).toStrictEqual([first]);
  });

  it("waits for its first choice rather than buy a cheaper one", () => {
    // A train is $3,500 here, and everything else is $1,000 or less.
    const rules = { landGrant: 0 };
    expect(bought({ style: "dispatcher", cash: [3000], rules })).toStrictEqual(
      [],
    );
  });

  it("buys something else once its first choice would come too late", () => {
    // 2 players: 6 turns left in round 8, and a train needs 7.
    expect(
      bought({ style: "dispatcher", cash: [9000], round: 8 }),
    ).toStrictEqual(["speed"]);
  });

  it.each(styles)("later buys what it can afford, as %s", (style) => {
    const next = (cash: number) => bought({ style, cash: [cash], spent: 1 });
    expect(next(9000)).toStrictEqual(["crew"]);
    const rules = { crewCost: 9000, landGrant: 0 };
    expect(bought({ style, cash: [1300], spent: 1, rules })).toStrictEqual([
      "speed",
    ]);
  });

  it("keeps $300 back", () => {
    const rules = { landGrant: 0 };
    const roamer = (cash: number) =>
      bought({ style: "roamer", cash: [cash], rules });
    expect(roamer(1300)).toStrictEqual(["speed"]);
    expect(roamer(1299)).toStrictEqual([]);
  });

  it("goes by the prices in the rules", () => {
    const rules = { speedCosts: [500, 2000] };
    expect(bought({ style: "roamer", cash: [800], rules })).toStrictEqual([
      "speed",
    ]);
  });

  it("stops when too few turns are left", () => {
    // 2 players: 5 turns left in round 9, 4 in round 10.
    const late = (round: number) =>
      bought({ style: "roamer", cash: [1300], round });
    expect(late(9)).toStrictEqual(["speed"]);
    expect(late(10)).toStrictEqual([]);
  });

  it("buys in any city", () => {
    expect(
      bought({ style: "dispatcher", cash: [9000], home: "St. Louis" }),
    ).toStrictEqual(["train"]);
  });
});

describe("givesAwayTheWin", () => {
  const nearly = (cash: number[], round = 5) =>
    scene({ own: [NEARLY_SETTLED], cash, round });

  it("is true for the last track unless strictly ahead", () => {
    const against = (cash: number) =>
      givesAwayTheWin(nearly([1000, cash]), "p0", lastTrack);
    expect(against(9000)).toBe(true);
    expect(against(1000)).toBe(true);
    expect(against(999)).toBe(false);
  });

  it("is false for a track that does not drive the spike", () => {
    const other = trackId("Kansas City", "Wichita");
    expect(givesAwayTheWin(nearly([1000, 9000]), "p0", other)).toBe(false);
  });

  it("is false after the spike", () => {
    const driven = nearly([1000, 9000]);
    driven.finalRound = 6;
    expect(givesAwayTheWin(driven, "p0", lastTrack)).toBe(false);
  });

  it.each(["on the way", "as an extra build"])(
    "keeps a roamer from the last track %s",
    (when) => {
      const buildsLast = (rivalCash: number) => {
        const state = scene({
          own: [NEARLY_SETTLED],
          home: "Jackson",
          cash: [1000, rivalCash],
          round: 5,
          held: ["ore"],
          wants: { Memphis: ["ore", 1] },
        });
        if (when === "as an extra build")
          state.players[0]!.trains[0]!.movesLeft = 0;
        const { state: after, actions } = playTurn(state);
        const built = actions.flatMap((a) =>
          a.type === "build" ? [a.track] : [],
        );
        expect(built.includes(lastTrack)).toBe(after.finalRound !== null);
        return after.finalRound !== null;
      };
      expect(scoreOf(scene({ cash: [1000] }), "p0")).toBe(4);
      expect(buildsLast(0)).toBe(true);
      expect(buildsLast(9000)).toBe(false);
    },
  );
});

describe("extraBuild", () => {
  const GULF: Pair[] = [
    ["New Orleans", "Mobile"],
    ["New Orleans", "Jackson"],
    ["Memphis", "Jackson"],
    ["Memphis", "Little Rock"],
  ];
  /** The Heartland without Wichita. */
  const HEARTLAND: Pair[] = [
    ["Kansas City", "St. Louis"],
    ["Kansas City", "Omaha"],
    ["Kansas City", "Des Moines"],
    ["Kansas City", "Springfield"],
  ];

  it.each(styles)("finishes a region as %s", (style) => {
    const state = scene({
      style,
      own: [GULF],
      home: "New Orleans",
      cash: [3000],
      round: 9,
    });
    const { state: after } = playTurn(state);
    expect(connectedRegions(state, "p0")).toStrictEqual([]);
    expect(connectedRegions(after, "p0")).toStrictEqual(["Gulf"]);
  });

  it("builds the next track toward a train's target first", () => {
    const state = scene({ own: [GULF], home: "New Orleans", cash: [3000] });
    expect(extraBuild(state, "p0", "roamer", ["Houston"])).toBe(
      trackId("Houston", "New Orleans"),
    );
    expect(extraBuild(state, "p0", "roamer", [null])).not.toBe(
      trackId("Houston", "New Orleans"),
    );
  });

  it("keeps $100 back when building toward a target", () => {
    const at = (cash: number) =>
      extraBuild(
        scene({ own: [GULF], home: "New Orleans", cash: [cash] }),
        "p0",
        "roamer",
        ["Houston"],
      );
    expect(at(700)).toBe(trackId("Houston", "New Orleans"));
    expect(at(699)).not.toBe(trackId("Houston", "New Orleans"));
  });

  it("can build from a train's city outside the network", () => {
    const state = scene({ own: [GULF], home: "New Orleans" });
    state.players[0]!.trains[0]!.position = { at: "city", city: "Springfield" };
    expect(extraBuild(state, "p0", "roamer", ["Kansas City"])).toBe(
      trackId("Kansas City", "Springfield"),
    );
  });

  it("starts on a region only with the time and cash to finish it", () => {
    // Birmingham costs $400 more and Little Rock $200.
    const at = (missing: number, turns: number, cash: number) => {
      const state = scene({
        own: [GULF.slice(0, 5 - missing)],
        home: "New Orleans",
        cash: [cash],
        round: 9,
        rules: { landGrant: 0 },
      });
      if (turns < 3) state.finalRound = 8 + turns;
      return extraBuild(state, "p0", "roamer", [null]) !== null;
    };
    expect(at(2, 1, 3000)).toBe(false);
    expect(at(2, 2, 3000)).toBe(true);
    // Counts on $350 more by the next turn.
    expect(at(2, 2, 250)).toBe(true);
    expect(at(2, 2, 249)).toBe(false);
    // Keeps $200 back until the last two turns.
    expect(at(1, 4, 599)).toBe(false);
    expect(at(1, 4, 600)).toBe(true);
    expect(at(1, 2, 400)).toBe(true);
  });

  it("looks ahead from the city a moving train will reach", () => {
    const state = scene({ own: [GULF], home: "New Orleans", cash: [3000] });
    state.players[0]!.trains[0]!.position = {
      at: "track",
      track: trackId("Memphis", "Jackson"),
      to: "Memphis",
      left: 1,
    };
    expect(extraBuild(state, "p0", "roamer", ["Springfield"])).toBe(
      trackId("Springfield", "Memphis"),
    );
  });

  it("builds for a land grant, keeping $300 back", () => {
    const at = (cash: number) => {
      // Little Rock-Memphis costs $200 and earns $300.
      const state = scene({ home: "Memphis", cash: [cash], round: 12 });
      return extraBuild(state, "p0", "roamer", [null]);
    };
    expect(at(500)).toBe(trackId("Memphis", "Little Rock"));
    expect(at(499)).toBeNull();
  });

  it.each<[string, Pair[], BotStyle, BotStyle]>([
    ["New Orleans", GULF, "trader", "specialist"],
    ["Kansas City", HEARTLAND, "specialist", "trader"],
  ])("pays more for the kind of region it leans to, %s", (...row) => {
    const [home, own, keen, other] = row;
    const at = (style: BotStyle) => {
      const state = scene({
        own: [own],
        home,
        cash: [5000],
        round: 9,
        // The last track costs $1,000, for a reward of $900.
        rules: { landGrant: 0, pointsPerRegion: 0, trackCostPerSpace: 500 },
      });
      state.finalRound = 12;
      return extraBuild(state, "p0", style, [null]);
    };
    expect(at(keen)).not.toBeNull();
    expect(at(other)).toBeNull();
    expect(at("roamer")).toBeNull();
  });

  it("finishes a region for its reward alone", () => {
    const state = scene({
      own: [GULF],
      home: "New Orleans",
      cash: [3000],
      round: 9,
      rules: { landGrant: 0, pointsPerRegion: 0 },
    });
    const next = () => extraBuild(state, "p0", "roamer", [null]);
    expect(next()).not.toBeNull();
    reward.off = true;
    expect(next()).toBeNull();
  });

  it("drives the spike when the lead outlasts the cost", () => {
    const at = (rivalCash: number) => {
      const state = scene({
        own: [NEARLY_SETTLED],
        cash: [2000, rivalCash],
        round: 12,
      });
      // Nothing else is worth building.
      reward.off = true;
      state.rules.landGrant = 0;
      state.rules.pointsPerRegion = 0;
      const track = extraBuild(state, "p0", "roamer", [null]);
      return track !== null && allSettled(state, track);
    };
    // 8 points now, 6.4 after paying $400.
    expect(at(1500)).toBe(true);
    expect(at(1750)).toBe(false);
  });

  describe("with a region still far from settled", () => {
    const far = (cash: number[], round: number) => {
      // Leaves out three tracks around New Orleans and Jackson.
      const state = scene({ own: [NEARLY_SETTLED.slice(0, -2)], cash, round });
      reward.off = true;
      state.rules.landGrant = 0;
      state.rules.pointsPerRegion = 0;
      return state;
    };
    const next = (state: GameState) =>
      extraBuild(state, "p0", "roamer", [null]);

    it("finishes the game when ahead, as its usual length nears", () => {
      const state = far([20_000, 0], 12);
      let builds = 0;
      while (!allSettled(state)) {
        const track = next(state);
        expect(track).not.toBeNull();
        state.owners[track!] = "p0";
        expect(++builds).toBeLessThanOrEqual(3);
      }
      expect(builds).toBeGreaterThan(1);
    });

    it("waits before then, and when behind", () => {
      // 2 players: 8 turns left in round 6, 7 in round 7.
      expect(next(far([20_000, 0], 6))).toBeNull();
      expect(next(far([20_000, 0], 7))).not.toBeNull();
      expect(next(far([20_000, 30_000], 12))).toBeNull();
      expect(next(far([20_000, 30_000], 30))).toBeNull();
    });

    it("minds the cost to its lead only for a while", () => {
      expect(next(far([3000, 2500], 12))).toBeNull();
      expect(next(far([3000, 2500], 19))).not.toBeNull();
    });
  });

  it("moves on to the next idea when the first gives away the win", () => {
    const state = scene({
      own: [NEARLY_SETTLED],
      cash: [3000, 9000],
      round: 5,
    });
    const track = extraBuild(state, "p0", "roamer", ["Memphis"]);
    expect(track).not.toBeNull();
    expect(givesAwayTheWin(state, "p0", track!)).toBe(false);
  });
});

describe("a leader whose own network is boxed in", () => {
  it("rides to the last region and builds from the train", () => {
    let state = scene({
      own: [[], NEARLY_SETTLED.slice(0, -1)],
      home: "Omaha",
      cash: [20_000, 0],
      round: 12,
    });
    for (const track of boardOf(state).tracksAt.get("Omaha")!)
      state.owners[track] = "p1";
    expect(allSettled(state)).toBe(false);
    let memory = newMemory(1);
    while (state.finalRound === null) {
      ({ state, memory } = playTurn(state, memory));
      if (state.finalRound === null)
        state = must(state, { type: "endTurn", player: "p1" });
      expect(state.round).toBeLessThan(18);
    }
    expect(state.spikeBy).toBe("p0");
  });
});

describe("a leader cut off from the last regions", () => {
  // Every region is linked inside, and one of them to nothing else.
  it.each(["Heartland", "Great Lakes", "Texas/Oklahoma", "Gulf"])(
    "goes to an end of the missing track its train can reach, %s",
    (island) => {
      const train = island === "Heartland" ? "Houston" : "Omaha";
      const state = scene({ home: train, cash: [20_000, 0], round: 12 });
      const board = boardOf(state);
      const isIsland = (city: CityId) =>
        board.cities.get(city)!.region === island;
      for (const { id, from, to } of board.tracks.values())
        if (isIsland(from) === isIsland(to)) state.owners[id] = "p1";
      // Boxed in at home.
      for (const id of board.tracksAt.get(train)!) state.owners[id] = "p1";
      expect(allSettled(state)).toBe(false);
      const stop = endingStop(state, "p0");
      expect(stop).not.toBeNull();
      expect(isIsland(stop!.city)).toBe(false);
    },
  );
});

describe("opening", () => {
  const fresh = (seed: number) =>
    createGame({
      seed,
      players: homes.map((name) => ({ name, bot: "roamer" })),
    });

  it("picks a free home city, using only its own random numbers", () => {
    let state = fresh(3);
    const [first, rng] = pickHome(state, "roamer", 7);
    expect(pickHome(state, "roamer", 7)).toStrictEqual([first, rng]);
    expect(rng).not.toBe(7);
    state = must(state, { type: "chooseHome", player: "p0", city: first });
    for (let seed = 0; seed < 50; seed++)
      expect(pickHome(state, "roamer", seed)[0]).not.toBe(first);
  });

  it("only picks starter track in the home region", () => {
    const state = scene({ home: "Little Rock" });
    state.phase = { kind: "starterTrack", pick: 0 };
    // So that orders count for nothing.
    state.rules.orderPay3 = 0;
    const { cities, tracks } = boardOf(state);
    const local = Array.from({ length: 200 }, (_, seed) =>
      tracks.get(pickStarter(state, seed)[0]),
    ).filter((track) =>
      [track!.from, track!.to].every(
        (city) => cities.get(city)!.region === "Gulf",
      ),
    );
    expect(local).toHaveLength(200);
  });

  it("places starter track without any cash", () => {
    const state = scene({ home: "Chicago", cash: [0] });
    state.phase = { kind: "starterTrack", pick: 0 };
    expect(boardOf(state).tracks.has(pickStarter(state, 1)[0])).toBe(true);
  });

  it("prefers longer starter track, since it is free", () => {
    const state = scene({ home: "Chicago" });
    state.phase = { kind: "starterTrack", pick: 0 };
    state.rules.orderPay3 = 0;
    const { tracks } = boardOf(state);
    const long = Array.from({ length: 200 }, (_, seed) =>
      tracks.get(pickStarter(state, seed)[0])!,
    ).filter(({ spaces }) => spaces > 1);
    expect(long.length).toBeGreaterThan(150);
  });

  it("still picks when every free track is inside its network", () => {
    const state = scene({ home: "Chicago" });
    state.phase = { kind: "starterTrack", pick: 4 };
    const inside = trackId("Milwaukee", "Grand Rapids");
    const mine = [
      trackId("Chicago", "Milwaukee"),
      trackId("Chicago", "Grand Rapids"),
    ];
    for (const { id } of boardOf(state).tracks.values())
      if (id !== inside) state.owners[id] = mine.includes(id) ? "p0" : "p1";
    expect(pickStarter(state, 1)[0]).toBe(inside);
  });
});

describe("newMemories", () => {
  it("gives every seat its own repeatable memory", () => {
    const memories = newMemories(7, 4);
    expect(memories).toStrictEqual(newMemories(7, 4));
    expect(new Set(memories.map((m) => m.rng)).size).toBe(4);
    expect(memories.every((m) => m.targets.length === 0)).toBe(true);
    expect(newMemories(8, 4)).not.toStrictEqual(memories);
  });
});
