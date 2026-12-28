import { useEffect } from "react";
import { useStore, type StoreApi } from "zustand";
import type { Job } from "../engine/index.ts";
import { WS_PATH } from "../net/protocol.ts";
import { readName, writeName } from "./name.ts";
import { createNet, type NetStore } from "./netStore.ts";
import type { Plan } from "./plan.ts";
import type { Play } from "./shown.ts";
import { createGameStore, tableOf, type GameStore } from "./store.ts";
import { pauseBefore } from "./table.ts";
import { followServer } from "./update.ts";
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
const random32 = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;

/** The game played on this device. */
export const localGame = createGameStore({ storage, newSeed: random32 });

const online = createNet({
  open: () =>
    new WebSocket(`${location.origin.replace(/^http/, "ws")}${WS_PATH}`),
  onOutdated: () => void followServer(),
  buildId: BUILD_ID,
  window,
  document,
  fetch: (url, init) => window.fetch(url, init),
  storage,
  history: window.history,
  path: () => location.pathname,
  // `randomUUID` is missing on a phone that is not on https, as in `dev:mp`.
  newId: () => `${random32()}-${random32()}`,
});
/** The online room, if this device is in one. */
export const net = online.store;
export function startNet(): void {
  // The game on this device waits in the menu, for after the room.
  net.subscribe(({ route }) => {
    const { screen, leave } = localGame.getState();
    if (route.kind !== "local" && screen === "game") leave();
  });
  online.start();
}

/** The last name used on this device. */
export const lastName = {
  get: () => readName(storage),
  set: (name: string) => writeName(storage, name),
};

const shownGame = ({ route }: NetStore): StoreApi<Play> =>
  // A `GameStore` has more than the screens need.
  route.kind === "local"
    ? (localGame as unknown as StoreApi<Play>)
    : online.game;

/** The game on the screen: an online one, or else the one played here. */
export const gameStore = {
  getState: (): Play => shownGame(net.getState()).getState(),
};

/** Shows where the job here goes, so it can be taken or left. */
export function lookOver({ from, to }: Job): void {
  const { openSheet, select } = gameStore.getState();
  openSheet(null);
  select({ kind: "trip", from, to });
}

export function useNet<T>(selector: (store: NetStore) => T): T {
  return useStore(net, selector);
}
export function useLocalGame<T>(selector: (store: GameStore) => T): T {
  return useStore(localGame, selector);
}
export function useGame<T>(selector: (store: Play) => T): T {
  return useStore(useNet(shownGame), selector);
}

/** Plays out bot turns and drives, one step at a time. The server does that for
 * an online game. */
export function useAutoplay(): void {
  const game = useLocalGame((s) => s.game);
  const here = useNet(({ route }) => route.kind === "local");
  const playing = useLocalGame((s) => s.screen === "game") && here;
  const pause = useLocalGame((s) => {
    const table = tableOf(s);
    return table && pauseBefore(table);
  });
  useEffect(() => {
    if (!game || !playing || pause === null) return;
    const timer = setTimeout(localGame.getState().step, pause);
    return () => clearTimeout(timer);
  }, [game, playing, pause]);
}

const NO_PLAN: Plan = [];

const seatOf = ({ game, seat }: Play): number =>
  seat ?? (game ? viewerOf(game) : 0);

/** The seat of the person looking. */
export const useViewer = (): number => useGame(seatOf);

/** The route of the person looking. */
export const usePlan = (): Plan =>
  useGame((s) => s.plans[seatOf(s)] ?? NO_PLAN);
