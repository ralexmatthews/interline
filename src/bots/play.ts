import {
  applyAction,
  createGame,
  type Action,
  type GameState,
  type Rules,
} from "../engine/index.ts";
import { decide, newMemories } from "./decide.ts";
import type { BotStyle } from "./styles.ts";

/** Bots normally finish long before this. */
export const MAX_ROUNDS = 80;

/** `turns` counts the turns each player ended. */
export type GameRecord = {
  final: GameState;
  actions: Action[];
  turns: number[];
};

export function playGame(options: {
  seed: number;
  styles: BotStyle[];
  rules?: Partial<Rules>;
  /** Stops an unfinished game after this round. */
  maxRounds?: number;
  onState?: (state: GameState) => void;
}): GameRecord {
  const { seed, styles, rules, maxRounds = MAX_ROUNDS, onState } = options;
  let state = createGame({
    seed,
    players: styles.map((bot, i) => ({ name: `P${i}`, bot })),
    rules,
  });
  const memories = newMemories(seed, styles.length);

  const actions: Action[] = [];
  const turns = styles.map(() => 0);
  onState?.(state);
  while (state.phase.kind !== "gameOver" && state.round <= maxRounds) {
    const seat = state.current;
    const { action, memory } = decide(state, memories[seat]!);
    const result = applyAction(state, action);
    if (result.error)
      throw new Error(
        `Illegal bot action: seed ${seed}, ${styles[seat]}, ` +
          `${JSON.stringify(action)}: ${result.error.message}`,
      );
    memories[seat] = memory;
    actions.push(action);
    if (action.type === "endTurn") turns[seat]!++;
    state = result.state;
    onState?.(state);
  }
  return { final: state, actions, turns };
}
