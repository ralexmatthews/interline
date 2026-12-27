import { useEffect } from "react";
import { useStore } from "zustand";
import { createGameStore, isBotTurn, type GameStore } from "./store.ts";
import { readName, writeName } from "./name.ts";
import type { Plan } from "./plan.ts";
import { viewerOf } from "./view.ts";

/** How long each move stays on screen before the next, in ms. */
const GO_PAUSE = 120;
/** Before auto drive sets off, so there is time to stop it. */
const AUTO_PAUSE = 900;
const BOT_DRIVE_PAUSE = 70;
const BOT_PAUSE = 480;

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
  const going = useGame((s) => s.going);
  const last = useGame((s) => s.lastAction);
  const playing = useGame((s) => s.screen === "game");
  useEffect(() => {
    if (!game || !playing) return;
    const bot = isBotTurn(game);
    if (!going && !bot) return;
    const { goStep, botStep } = gameStore.getState();
    const timer = setTimeout(
      going ? goStep : botStep,
      going
        ? last === "endDay"
          ? AUTO_PAUSE
          : GO_PAUSE
        : last === "drive"
          ? BOT_DRIVE_PAUSE
          : BOT_PAUSE,
    );
    return () => clearTimeout(timer);
  }, [game, going, last, playing]);
}

const NO_PLAN: Plan = [];

/** The route of the person looking. */
export const usePlan = (): Plan =>
  useGame(({ game, plans }) => (game && plans[viewerOf(game)]) || NO_PLAN);
