import { highwaysOf, scoreOf } from "../engine/index.ts";
import type { GameRecord } from "./play.ts";
import type { BotStyle } from "./styles.ts";

export type Spread = { p10: number; p50: number; p90: number };
/** The rest is per player. */
export type Summary = {
  games: number;
  /** Share of games that ended by themselves. */
  finished: number;
  days: Spread;
  soldOut: Spread;
  winner: Spread;
  last: Spread;
  winnerHighways: number;
  lastHighways: number;
  jobs: number;
  /** Paid to rivals and to the bank for nights. */
  toRivals: number;
  toBank: number;
  /** Win rate over fair share. */
  styles: Partial<
    Record<
      BotStyle,
      { seats: number; winVsFair: number; score: number; upgrades: number }
    >
  >;
};

const spread = (values: number[]): Spread => {
  const sorted = values.toSorted((a, b) => a - b);
  const at = (share: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ??
    NaN;
  return { p10: at(0.1), p50: at(0.5), p90: at(0.9) };
};
const mean = (values: number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** Needs at least one game, with a bot in every seat. */
export function summarize(records: GameRecord[]): Summary {
  const styles = new Map<
    BotStyle,
    { wins: number[]; scores: number[]; upgrades: number[] }
  >();
  const games = records.map(({ final, soldOut }) => {
    const players = final.players
      .map((player) => ({
        ...player,
        score: scoreOf(final, player.id),
        highways: highwaysOf(final, player.id).length,
      }))
      .toSorted((a, b) => b.score - a.score);
    const winners = final.phase.kind === "gameOver" ? final.phase.winners : [];
    for (const { id, bot, score, upgrades } of players) {
      const style = styles.get(bot as BotStyle) ?? {
        wins: [],
        scores: [],
        upgrades: [],
      };
      style.upgrades.push(upgrades.length);
      style.wins.push(
        winners.includes(id) ? players.length / winners.length : 0,
      );
      style.scores.push(score);
      styles.set(bot as BotStyle, style);
    }
    return { final, soldOut, players };
  });
  const all = games.flatMap(({ players }) => players);
  const paid = mean(all.map((p) => p.ledger.nightsPaid));
  const received = mean(all.map((p) => p.ledger.nightsReceived));
  return {
    games: records.length,
    finished: mean(
      games.map(({ final }) => Number(final.phase.kind === "gameOver")),
    ),
    days: spread(games.map(({ final }) => final.day)),
    soldOut: spread(games.flatMap(({ soldOut }) => soldOut ?? [])),
    winner: spread(games.map(({ players }) => players[0]!.score)),
    last: spread(games.map(({ players }) => players.at(-1)!.score)),
    winnerHighways: mean(games.map(({ players }) => players[0]!.highways)),
    lastHighways: mean(games.map(({ players }) => players.at(-1)!.highways)),
    jobs: mean(all.map((p) => p.delivered)),
    toRivals: received,
    toBank: paid - received,
    styles: Object.fromEntries(
      [...styles].map(([style, { wins, scores, upgrades }]) => [
        style,
        {
          seats: wins.length,
          winVsFair: mean(wins),
          score: mean(scores),
          upgrades: mean(upgrades),
        },
      ]),
    ),
  };
}
