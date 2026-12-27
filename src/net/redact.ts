import type { GameState } from "../engine/index.ts";

/** Stands for anyone not played on the device this is sent to. */
const ELSEWHERE = "elsewhere";

/**
 * The game as one device gets it, with `seat` as the one it plays, or null.
 *
 * Nobody can work out the next jobs, or see what kind of bot they are up
 * against. Everyone else looks like a bot, so the board and the screens treat
 * their turns as they do in a game against bots: there is nothing to press.
 */
export const redact = (game: GameState, seat: number | null): GameState => ({
  ...game,
  seed: 0,
  rng: 0,
  players: game.players.map((player, i) => ({
    ...player,
    bot: i === seat ? null : ELSEWHERE,
  })),
});
