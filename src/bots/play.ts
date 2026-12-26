import {
  applyAction,
  createGame,
  type Action,
  type GameState,
  type Rules,
} from "../engine/index.ts";
import { decide, newMemories } from "./decide.ts";
import type { BotStyle } from "./styles.ts";

/** Bots finish long before this. */
export const MAX_DAYS = 200;

export type GameRecord = {
  final: GameState;
  actions: Action[];
  /** The day the last highway was sold. */
  soldOut: number | null;
};

export function playGame(options: {
  seed: number;
  styles: BotStyle[];
  rules?: Partial<Rules>;
  onState?: (state: GameState) => void;
}): GameRecord {
  const { seed, styles, rules, onState } = options;
  let state = createGame({
    seed,
    players: styles.map((bot, i) => ({ name: `P${i}`, bot })),
    rules,
  });
  const memories = newMemories(styles.length);
  const actions: Action[] = [];
  let soldOut: number | null = null;
  onState?.(state);
  while (state.phase.kind !== "gameOver" && state.day <= MAX_DAYS) {
    const seat = state.current;
    const { action, memory } = decide(state, memories[seat]!);
    const result = applyAction(state, action);
    if (result.error)
      throw new Error(
        `Illegal bot action: seed ${seed}, ${styles[seat]}, day ${state.day}, ` +
          `${JSON.stringify(action)}: ${result.error.message}`,
      );
    memories[seat] = memory;
    actions.push(action);
    if (result.events.some((event) => event.kind === "soldOut"))
      soldOut = state.day;
    state = result.state;
    onState?.(state);
  }
  return { final: state, actions, soldOut };
}
