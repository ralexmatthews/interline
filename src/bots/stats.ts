import {
  connectedRegions,
  scoreOf,
  tracksOf,
  type Upgrade,
} from "../engine/index.ts";
import type { GameRecord } from "./play.ts";
import type { BotStyle } from "./styles.ts";

/** `score`, `loads`, `tracks` and `regions` are per player. */
export type Summary = {
  games: number;
  rounds: { p10: number; p50: number; p90: number };
  /** Share of games that never drove the spike. */
  unfinished: number;
  score: number;
  /** Delivered. */
  loads: number;
  tracks: number;
  regions: number;
  /**
   * Win rate over fair share, for whoever connects a region first. NaN when
   * nobody did.
   */
  firstConnectedWins: number;
  /** By the first upgrade a player bought. The shares leave out the rest. */
  firstUpgrades: Partial<Record<Upgrade, { share: number; winVsFair: number }>>;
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
  let loads = 0;
  let tracks = 0;
  let regions = 0;
  let connectors = 0;
  let connectorWins = 0;
  const firstUpgrades = new Map<Upgrade, { n: number; wins: number }>();
  const styles = new Map<
    BotStyle,
    { n: number; wins: number; score: number }
  >();

  for (const { final, actions, firstConnected } of records) {
    const players = final.players.length;
    const scores = final.players.map(({ id }) => scoreOf(final, id));
    const best = Math.max(...scores);
    // Ties on score share the win; the C simulator has no tie-breakers.
    const tied = scores.filter((s) => s === best).length;
    if (firstConnected !== null) connectors++;

    final.players.forEach(({ id, bot, delivered }, i) => {
      seats++;
      score += scores[i]!;
      loads += delivered;
      tracks += tracksOf(final, id).length;
      regions += connectedRegions(final, id).length;

      const win = scores[i] === best ? players / tied : 0;
      if (id === firstConnected) connectorWins += win;
      const bought = actions.find(
        (action) => action.type === "upgrade" && action.player === id,
      );
      if (bought?.type === "upgrade") {
        const sum = firstUpgrades.get(bought.upgrade) ?? { n: 0, wins: 0 };
        sum.n++;
        sum.wins += win;
        firstUpgrades.set(bought.upgrade, sum);
      }

      const style = bot as BotStyle;
      const sum = styles.get(style) ?? { n: 0, wins: 0, score: 0 };
      sum.n++;
      sum.wins += win;
      sum.score += scores[i]!;
      styles.set(style, sum);
    });
  }

  const buyers = [...firstUpgrades.values()].reduce((sum, { n }) => sum + n, 0);
  return {
    games,
    rounds: { p10: percentile(1), p50: percentile(5), p90: percentile(9) },
    unfinished:
      records.filter(({ final }) => final.spikeBy === null).length / games,
    score: score / seats,
    loads: loads / seats,
    tracks: tracks / seats,
    regions: regions / seats,
    firstConnectedWins: connectorWins / connectors,
    firstUpgrades: Object.fromEntries(
      [...firstUpgrades].map(([upgrade, { n, wins }]) => [
        upgrade,
        { share: n / buyers, winVsFair: wins / n },
      ]),
    ),
    styles: Object.fromEntries(
      [...styles].map(([style, sum]) => [
        style,
        { winVsFair: sum.wins / sum.n, score: sum.score / sum.n },
      ]),
    ),
  };
}
