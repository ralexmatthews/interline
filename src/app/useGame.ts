import { useEffect } from "react";
import { useStore } from "zustand";
import { readName, writeName } from "./name.ts";
import type { Plan } from "./plan.ts";
import { createGameStore, tableOf, type GameStore } from "./store.ts";
import { pauseBefore } from "./table.ts";
import { viewerOf } from "./view.ts";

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

const storage = browserStorage();

export const gameStore = createGameStore({
  storage,
  newSeed: () => crypto.getRandomValues(new Uint32Array(1))[0]!,
});

/** The name last played under on this device. */
export const lastName = {
  get: () => readName(storage),
  set: (name: string) => writeName(storage, name),
};

export function useGame<T>(selector: (store: GameStore) => T): T {
  return useStore(gameStore, selector);
}

/** Plays out bot turns and drives, one step at a time. */
export function useAutoplay(): void {
  const game = useGame((s) => s.game);
  const playing = useGame((s) => s.screen === "game");
  const pause = useGame((s) => {
    const table = tableOf(s);
    return table && pauseBefore(table);
  });
  useEffect(() => {
    if (!game || !playing || pause === null) return;
    const timer = setTimeout(gameStore.getState().step, pause);
    return () => clearTimeout(timer);
  }, [game, playing, pause]);
}

const NO_PLAN: Plan = [];

/** The route of the person looking. */
export const usePlan = (): Plan =>
  useGame(({ game, plans }) => (game && plans[viewerOf(game)]) || NO_PLAN);
