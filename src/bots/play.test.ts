import { describe, expect, it } from "vitest";
import { createGame, type GameState } from "../engine/index.ts";
import { expectSound, inTurn, must } from "../engine/testUtils.ts";
import { MAX_ROUNDS, playGame } from "./play.ts";
import { summarize } from "./stats.ts";
import { STYLES, type BotStyle } from "./styles.ts";

const styles = Object.keys(STYLES) as BotStyle[];

describe("playGame", () => {
  it.each([2, 3, 4, 5, 6])(
    "plays sound, replayable %i-player games",
    (players) => {
      for (const seed of [players, players + 100]) {
        const seats = Array.from(
          { length: players },
          (_, i) => styles[(seed + i) % styles.length]!,
        );
        let last: GameState | undefined;
        const { final, actions, turns } = playGame({
          seed,
          styles: seats,
          onState: (state) => {
            expectSound(state);
            last = state;
          },
        });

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
    30_000,
  );

  it("takes rule overrides and stops after a round", () => {
    const { final, turns } = playGame({
      seed: 1,
      styles: ["balanced", "compact"],
      rules: { toll: 150 },
      maxRounds: 2,
    });
    expect(final.rules.toll).toBe(150);
    expect(final.phase.kind).toBe("turn");
    expect(turns).toStrictEqual([2, 2]);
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
  return { final: state, actions: [], turns: [] };
}

describe("summarize", () => {
  it("averages over games, players and styles", () => {
    const summary = summarize([
      ended({
        round: 21,
        seats: ["compact", "balanced"],
        cash: [250, 3000], // scores 1 and 12
        delivered: [0, 4],
        spike: true,
      }),
      // p0 connects the Heartland: 10 + 5 points against 2.
      ended({
        round: 8,
        seats: ["balanced", "compact"],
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
      }),
      // Level on score, so the win is split whatever the tie-breakers say.
      ended({
        round: 12,
        seats: ["balanced", "compact"],
        cash: [1000, 1100],
        delivered: [6, 8],
        own: { own: [[], [["Dallas", "Houston"]]] },
      }),
    ]);

    expect(summary).toStrictEqual({
      games: 3,
      rounds: { p10: 8, p50: 12, p90: 21 },
      unfinished: 1 / 3,
      score: 38 / 6,
      tickets: 4,
      tracks: 1,
      regions: 1 / 6,
      styles: {
        compact: { winVsFair: (0.5 / 3) * 2, score: 7 / 3 },
        balanced: { winVsFair: (2.5 / 3) * 2, score: 31 / 3 },
      },
    });
  });
});
