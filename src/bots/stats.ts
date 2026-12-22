import { connectedRegions, scoreOf, tracksOf } from "../engine/index.ts";
import type { GameRecord } from "./play.ts";
import type { BotStyle } from "./styles.ts";

/** `score`, `tickets`, `tracks` and `regions` are per player. */
export type Summary = {
  games: number;
  rounds: { p10: number; p50: number; p90: number };
  /** Share of games that never drove the spike. */
  unfinished: number;
  score: number;
  tickets: number;
  tracks: number;
  regions: number;
  styles: Partial<Record<BotStyle, { winVsFair: number; score: number }>>;
};

/** Needs at least one game, with a bot in every seat. */
export function summarize(records: GameRecord[]): Summary {
  const games = records.length;
  const rounds = records.map(({ final }) => final.round).sort((a, b) => a - b);
  // As the C simulator picks them.
  const percentile = (tenths: number) =>
    rounds[Math.floor((games * tenths) / 10)]!;

  let seats = 0;
  let score = 0;
  let tickets = 0;
  let tracks = 0;
  let regions = 0;
  const styles = new Map<
    BotStyle,
    { n: number; wins: number; score: number }
  >();

  for (const { final } of records) {
    const players = final.players.length;
    const scores = final.players.map(({ id }) => scoreOf(final, id));
    const best = Math.max(...scores);
    // Ties on score share the win; the C simulator has no tie-breakers.
    const tied = scores.filter((s) => s === best).length;

    final.players.forEach(({ id, bot, delivered }, i) => {
      seats++;
      score += scores[i]!;
      tickets += delivered;
      tracks += tracksOf(final, id).length;
      regions += connectedRegions(final, id).length;

      const style = bot as BotStyle;
      const sum = styles.get(style) ?? { n: 0, wins: 0, score: 0 };
      sum.n++;
      sum.wins += scores[i] === best ? players / tied : 0;
      sum.score += scores[i]!;
      styles.set(style, sum);
    });
  }

  return {
    games,
    rounds: { p10: percentile(1), p50: percentile(5), p90: percentile(9) },
    unfinished:
      records.filter(({ final }) => final.spikeBy === null).length / games,
    score: score / seats,
    tickets: tickets / seats,
    tracks: tracks / seats,
    regions: regions / seats,
    styles: Object.fromEntries(
      [...styles].map(([style, sum]) => [
        style,
        { winVsFair: sum.wins / sum.n, score: sum.score / sum.n },
      ]),
    ),
  };
}
