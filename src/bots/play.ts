import {
  applyAction,
  createGame,
  nextInt,
  type Action,
  type GameState,
  type RngState,
  type Rules,
} from "../engine/index.ts";
import { decide, newMemory } from "./decide.ts";
import type { BotStyle } from "./styles.ts";

/** `turns` counts the turns each player ended. */
export type GameRecord = {
  final: GameState;
  actions: Action[];
  turns: number[];
};

/** Keeps the bots' random numbers apart from the game's. */
const BOT_STREAM = 0x5bd1e995;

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
  let rng: RngState = (seed ^ BOT_STREAM) >>> 0;
  const memories = styles.map(() => {
    const [memorySeed, next] = nextInt(rng, 2 ** 32);
    rng = next;
    return newMemory(memorySeed);
  });

  const actions: Action[] = [];
  const turns = styles.map(() => 0);
  onState?.(state);
  while (state.phase.kind !== "gameOver") {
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
