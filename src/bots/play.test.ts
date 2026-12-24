import { describe, expect, it } from "vitest";
import {
  connectedRegions,
  createGame,
  type GameState,
  type PlayerId,
  type Upgrade,
} from "../engine/index.ts";
import { expectSound, inTurn, must } from "../engine/testUtils.ts";
import { MAX_ROUNDS, playGame } from "./play.ts";
import { summarize } from "./stats.ts";
import { STYLES, type BotStyle } from "./styles.ts";

const styles = Object.keys(STYLES) as BotStyle[];

describe("playGame", () => {
  it.each([2, 3, 4, 5, 6])(
    "plays sound, replayable %i-player games",
    (players) => {
      // Games of 6 are long, so only a short one.
      const seeds = players === 6 ? [106] : [players, players + 100];
      for (const seed of seeds) {
        const seats = Array.from(
          { length: players },
          (_, i) => styles[(seed + i) % styles.length]!,
        );
        let last: GameState | undefined;
        let connector: PlayerId | null = null;
        const { final, actions, turns, firstConnected } = playGame({
          seed,
          styles: seats,
          onState: (state) => {
            expectSound(state);
            last = state;
            connector ??=
              state.players.find(
                (p) => connectedRegions(state, p.id).length > 0,
              )?.id ?? null;
          },
        });
        expect(firstConnected).toBe(connector);
        for (const { ledger } of final.players)
          expect(ledger.deliveries).toBeGreaterThan(0);

        expect(final.phase.kind).toBe("gameOver");
        expect(last).toBe(final);
        expect(final.players.map((p) => p.bot)).toStrictEqual(seats);
        expect(final.round).toBeLessThan(MAX_ROUNDS);
        expect(turns).toStrictEqual(seats.map(() => final.round));
        const start = createGame({
          seed,
          players: final.players.map(({ name, bot }) => ({ name, bot })),
        });
        expect(actions.reduce(must, start)).toStrictEqual(final);
      }
    },
    60_000,
  );

  it("takes rule overrides and stops after a round", () => {
    const { final, turns, firstConnected } = playGame({
      seed: 1,
      styles: ["roamer", "dispatcher"],
      rules: { toll: 150 },
      maxRounds: 1,
    });
    expect(final.rules.toll).toBe(150);
    expect(final.phase.kind).toBe("turn");
    expect(turns).toStrictEqual([1, 1]);
    expect(firstConnected).toBeNull();
  });
});

/** A finished two-player game. */
function ended(options: {
  round: number;
  seats: [BotStyle, BotStyle];
  cash: [number, number];
  delivered: [number, number];
  own?: Parameters<typeof inTurn>[1];
  spike?: boolean;
  firstConnected?: PlayerId;
  /** In the order bought. */
  upgrades?: [PlayerId, Upgrade][];
}) {
  const state = inTurn(["Kansas City", "Dallas"], {
    ...options.own,
    cash: options.cash,
    round: options.round,
  });
  state.players.forEach((player, i) => {
    player.bot = options.seats[i]!;
    player.delivered = options.delivered[i]!;
  });
  state.spikeBy = options.spike ? "p0" : null;
  state.phase = { kind: "gameOver", winners: [] };
  return {
    final: state,
    actions: (options.upgrades ?? []).map(
      ([player, upgrade]) =>
        ({ type: "upgrade", player, train: 0, upgrade }) as const,
    ),
    turns: [],
    firstConnected: options.firstConnected ?? null,
  };
}

describe("summarize", () => {
  it("averages over games, players and styles", () => {
    const summary = summarize([
      ended({
        round: 21,
        seats: ["dispatcher", "roamer"],
        cash: [250, 3000], // scores 1 and 12
        delivered: [0, 4],
        spike: true,
        firstConnected: "p0",
        upgrades: [
          ["p1", "crew"],
          ["p0", "slot"],
          ["p1", "slot"],
          ["p0", "speed"],
        ],
      }),
      // p0 connects the Heartland: 10 + 5 points against 2.
      ended({
        round: 8,
        seats: ["roamer", "dispatcher"],
        cash: [2500, 500],
        delivered: [4, 2],
        own: {
          own: [
            [
              ["Kansas City", "St. Louis"],
              ["Kansas City", "Omaha"],
              ["Kansas City", "Des Moines"],
              ["Kansas City", "Wichita"],
              ["Kansas City", "Springfield"],
            ],
          ],
        },
        spike: true,
        firstConnected: "p0",
        // p1 never buys one, so does not count.
        upgrades: [["p0", "train"]],
      }),
      // Level on score, so the win is split whatever the tie-breakers say.
      ended({
        round: 12,
        seats: ["roamer", "dispatcher"],
        cash: [1000, 1100],
        delivered: [6, 8],
        own: { own: [[], [["Dallas", "Houston"]]] },
        firstConnected: "p1",
      }),
    ]);

    expect(summary).toStrictEqual({
      games: 3,
      rounds: { p10: 8, p50: 12, p90: 21 },
      unfinished: 1 / 3,
      score: 38 / 6,
      loads: 4,
      tracks: 1,
      regions: 1 / 6,
      // A loss, a win and a shared win.
      firstConnectedWins: (1.5 / 3) * 2,
      firstUpgrades: {
        crew: { share: 1 / 3, winVsFair: 2 },
        slot: { share: 1 / 3, winVsFair: 0 },
        train: { share: 1 / 3, winVsFair: 2 },
      },
      styles: {
        dispatcher: { winVsFair: (0.5 / 3) * 2, score: 7 / 3 },
        roamer: { winVsFair: (2.5 / 3) * 2, score: 31 / 3 },
      },
    });
  });

  it("has no share of nothing", () => {
    const summary = summarize([
      ended({
        round: 9,
        seats: ["roamer", "dispatcher"],
        cash: [500, 0],
        delivered: [1, 1],
      }),
    ]);
    expect(summary.firstConnectedWins).toBeNaN();
    expect(summary.firstUpgrades).toStrictEqual({});
  });
});
