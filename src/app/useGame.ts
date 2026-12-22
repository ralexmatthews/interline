import { useEffect, useMemo } from "react";
import { useStore } from "zustand";
import { createGameStore, isBotTurn, type GameStore } from "./store.ts";
import { tripFor, type Trip } from "./trip.ts";

/** How long each move stays on screen before the next, in ms. */
const GO_PAUSE = 380;
const BOT_PAUSE = 520;

const refuse = () => {
  throw new Error("This browser blocks storage");
};
/** Used when a browser blocks storage, so the game can say so and go on. */
const BLOCKED: Storage = {
  length: 0,
  clear: refuse,
  getItem: refuse,
  key: refuse,
  removeItem: refuse,
  setItem: refuse,
};

function browserStorage(): Storage {
  try {
    return window.localStorage;
  } catch {
    return BLOCKED;
  }
}

export const gameStore = createGameStore({
  storage: browserStorage(),
  newSeed: () => crypto.getRandomValues(new Uint32Array(1))[0]!,
});

export function useGame<T>(selector: (store: GameStore) => T): T {
  return useStore(gameStore, selector);
}

/** Plays out bot turns and Go, one step at a time. */
export function useAutoplay(): void {
  const game = useGame((s) => s.game);
  const going = useGame((s) => s.going);
  const playing = useGame((s) => s.screen === "game");
  useEffect(() => {
    if (!game || !playing) return;
    const bot = isBotTurn(game);
    if (!going && !bot) return;
    const { goStep, botStep } = gameStore.getState();
    const timer = setTimeout(
      going ? goStep : botStep,
      going ? GO_PAUSE : BOT_PAUSE,
    );
    return () => clearTimeout(timer);
  }, [game, going, playing]);
}

/** The routes for what is selected, if it has any. */
export function useTrip(): Trip | null {
  const game = useGame((s) => s.game);
  const train = useGame((s) => s.train);
  const selection = useGame((s) => s.selection);
  return useMemo(
    () => (game && !isBotTurn(game) ? tripFor(game, train, selection) : null),
    [game, train, selection],
  );
}
