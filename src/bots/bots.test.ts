import { describe, expect, it } from "vitest";
import { distance, HIGHWAYS, spotAt } from "../data/highwayMap.ts";
import { highwaysOf, waysBetween, type GameState } from "../engine/index.ts";
import { expectSound, inTurn, must, soldOut } from "../engine/testUtils.ts";
import { decide, newMemories } from "./decide.ts";
import { shortestPath, stopToday } from "./driving.ts";
import { playGame } from "./play.ts";
import { summarize } from "./stats.ts";
import { STYLES, type BotStyle } from "./styles.ts";
import { trafficOn } from "./traffic.ts";

const names = Object.keys(STYLES) as BotStyle[];
const seats = (players: number) =>
  Array.from({ length: players }, (_, i) => names[i % names.length]!);

/** Bots play the rest of the current player's day. */
function playDay(state: GameState): GameState {
  let now = state;
  let [memory] = newMemories(1);
  while (now.day === state.day && now.current === state.current) {
    const decided = decide(now, memory!);
    memory = decided.memory;
    now = must(now, decided.action);
  }
  return now;
}

describe("full bot games", () => {
  it.each([2, 3, 4, 5, 6])(
    "with %i players end by themselves, with even turns and sound money",
    (players) => {
      let states = 0;
      const {
        final,
        actions,
        soldOut: day,
      } = playGame({
        seed: players,
        styles: seats(players),
        onState: (state) => {
          // The audit is slow, and money moves in only a few actions.
          if (states++ % 5 === 0) expectSound(state);
        },
      });
      expectSound(final);
      expect(final.phase.kind).toBe("gameOver");
      expect(Object.keys(final.owners)).toHaveLength(HIGHWAYS.size);
      expect(day).toBeLessThanOrEqual(final.day);
      const turns = final.players.map(
        ({ id }) =>
          actions.filter((a) => a.type === "endDay" && a.player === id).length,
      );
      expect(turns).toEqual(turns.map(() => final.day));
    },
    20_000,
  );

  it("play the same way from the same seed", () => {
    const play = () => playGame({ seed: 9, styles: seats(3) }).final;
    expect(play()).toStrictEqual(play());
  });

  it("add up to a summary", () => {
    const games = [1, 2].map((seed) => playGame({ seed, styles: seats(4) }));
    const summary = summarize(games);
    expect(summary).toMatchObject({ games: 2, finished: 1 });
    expect(summary.winner.p50).toBeGreaterThan(summary.last.p50);
    const wins = names.map((name) => summary.styles[name]!.winVsFair);
    expect(wins.reduce((a, b) => a + b)).toBeCloseTo(4);
  });
});

describe("driving", () => {
  it("follows a shortest way, one dot at a time", () => {
    const path = shortestPath("Denver", "Miami");
    expect(path).toHaveLength(distance("Denver", "Miami"));
    path.reduce((from, to) => {
      expect(spotAt(from).next).toContain(to);
      return to;
    }, "Denver");
  });

  it("goes all the way when it can get there today", () => {
    expect(stopToday(inTurn(["Miami", "Denver"]), "Key West")).toBe("Key West");
  });

  it("stops short to sleep on its own road", () => {
    const { path } = waysBetween("Denver", "Kansas City")[0]!;
    const west = waysBetween("Denver", "Grand Junction")[0]!.path;
    const stop = (start: string) =>
      stopToday(
        inTurn([start, "Miami"], { game: { owners: { "I-25": "p0" } } }),
        path[7]!,
      );
    // Three dots short of the day's range saves a paid night.
    expect(stop(west[4]!)).toBe("Denver");
    // Five would waste more than the night costs.
    expect(stop(west[2]!)).not.toBe("Denver");
  });
});

describe("deciding", () => {
  it("takes a job, and delivers it before taking another", () => {
    const state = playDay(inTurn(["Miami", "Denver"]));
    expect(state.players[0]!.at).not.toBe("Miami");
  });

  it("buys what its style wants first", () => {
    const bought = (bot: BotStyle) => {
      const state = inTurn(["Miami", "Denver"], {
        phase: { left: 0 },
        players: [{ bot, cash: 90_000 }],
      });
      return decide(state, newMemories(1)[0]!).action;
    };
    expect(bought("networker")).toMatchObject({ type: "buyHighway" });
    expect(bought("gearhead").type).not.toBe("buyHighway");
    expect(bought("collector")).toMatchObject({ type: "buyHighway" });
  });

  it("goes out of its way for a highway it wants, and sleeps there", () => {
    // Every other highway is taken, and Miami is a short drive from Key West.
    const owners = soldOut();
    delete owners["US-1"];
    const state = inTurn(["Miami", "Denver"], {
      game: { owners },
      players: [{ bot: "collector", cash: 90_000 }],
      rules: { highwayBase: 3000, highwayPerMeet: 700 },
    });
    expect(playDay(state).owners["US-1"]).toBe("p0");
  });

  it("runs once the highways are sold, if that wins", () => {
    const state = inTurn(["New York", "Denver"], {
      game: { owners: soldOut([...HIGHWAYS.keys()].slice(0, 30)) },
    });
    const { action } = decide(state, newMemories(1)[0]!);
    expect(action.type).toBe("startRun");
    const behind = { ...state, owners: soldOut() };
    expect(highwaysOf(behind, "p0")).toEqual([]);
    expect(decide(behind, newMemories(1)[0]!).action.type).not.toBe("startRun");
  });

  it("sleeps free, then at the bank, then with the poorest rival", () => {
    const night = (owners: Record<string, string>) =>
      decide(
        inTurn(["Denver", "Miami", "Boston"], {
          game: { owners },
          phase: { left: 0, bought: true },
          players: [
            { job: { from: "Miami", to: "Boston", pay: 1 } },
            {},
            { cash: 1 },
          ],
        }),
        newMemories(1)[0]!,
      ).action;
    const some = { "I-70": "p1", "I-25": "p2", "I-76 West": "p1" };
    const here = spotAt("Denver").highways;
    expect(night({ "I-70": "p1", "I-25": "p0" })).toMatchObject({
      highway: "I-25",
    });
    expect(night({ "I-70": "p1" })).toMatchObject({ highway: "I-25" });
    const all = Object.fromEntries(here.map((h) => [h, "p1"]));
    expect(night({ ...all, ...some })).toMatchObject({ highway: "I-25" });
  });
});

describe("traffic", () => {
  it("is heaviest on the long cross-country roads", () => {
    expect(trafficOn("I-70")).toBeGreaterThan(trafficOn("US-2"));
    expect(trafficOn("I-79")).toBeGreaterThan(0);
    for (const id of HIGHWAYS.keys()) expect(trafficOn(id)).toBeLessThan(0.3);
  });
});
