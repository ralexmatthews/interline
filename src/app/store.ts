import { createStore } from "zustand/vanilla";
import type { BotMemory } from "../bots/decide.ts";
import type { Action, PlayerSetup } from "../engine/index.ts";
import {
  cutAfter,
  withBuy,
  withLeg,
  withoutLastLeg,
  withSleep,
  type Plan,
} from "./plan.ts";
import { eraseGame, loadGame, writeGame } from "./save.ts";
import { NOTHING_OPEN, NOTHING_SHOWN, shownAfter, type Play } from "./shown.ts";
import {
  autoStep,
  isBotTurn,
  newTable,
  play,
  startGo,
  type Played,
  type Table,
} from "./table.ts";

/** A game played on this device, by people and bots. */
export type GameStore = Play & {
  screen: "menu" | "game";
  bots: BotMemory[];
  lastAction: Action["type"] | null;
  /** Why the saved game was not loaded. */
  refused: string | null;

  newGame: (players: PlayerSetup[]) => void;
  resume: () => void;
  /** Deletes the saved game, also one that could not be loaded. */
  erase: () => void;
  /** Moves a truck on its way, or a bot. */
  step: () => void;
  skipBots: () => void;
};

/** Null before the first game. */
export function tableOf(store: GameStore): Table | null {
  const { game, bots, plans, auto, going, lastAction, log } = store;
  return game && { game, bots, plans, auto, going, lastAction, log };
}

export function createGameStore(options: {
  storage: Storage;
  newSeed: () => number;
}) {
  const { storage, newSeed } = options;
  const loaded = loadGame(storage);
  const saved = loaded.kind === "ok" ? loaded.save : null;

  return createStore<GameStore>((set, get) => {
    const save = (): void => {
      const { game: state, bots, plans, auto, log } = get();
      if (state)
        set({
          saveFailed: !writeGame(storage, { state, bots, plans, auto, log }),
        });
    };

    /** False when nothing was allowed to happen. */
    const show = (before: Table, { table, events, notice }: Played) => {
      const { game } = table;
      const changed = game !== before.game;
      const shown =
        changed && shownAfter(get(), { ...before, seat: null }, game, events);
      set({ ...table, ...shown, notice });
      if (changed) save();
      return changed;
    };

    /** Changes the route of the person playing. */
    const change = (edit: (plan: Plan) => Plan): void => {
      const { game, plans } = get();
      if (!game || game.phase.kind !== "turn" || isBotTurn(game)) return;
      set({
        plans: plans.with(game.current, edit(plans[game.current]!)),
        selection: null,
        going: false,
        notice: null,
      });
      save();
    };

    return {
      screen: saved ? "game" : "menu",
      game: saved?.state ?? null,
      seat: null,
      bots: saved?.bots ?? [],
      plans: saved?.plans ?? [],
      auto: (saved?.plans ?? []).map((_, seat) => saved?.auto?.[seat] === true),
      going: false,
      lastAction: null,
      log: saved?.log ?? [],
      ...NOTHING_SHOWN,
      sheet: saved?.state.phase.kind === "gameOver" ? "score" : null,
      notice: null,
      saveFailed: false,
      refused: loaded.kind === "refused" ? loaded.message : null,

      newGame: (players) => {
        set({
          screen: "game",
          ...newTable(newSeed(), players),
          ...NOTHING_SHOWN,
          notice: null,
          refused: null,
        });
        save();
      },
      leave: () =>
        set({ screen: "menu", floats: [], going: false, ...NOTHING_OPEN }),
      resume: () => {
        const { game } = get();
        if (!game) return;
        const over = game.phase.kind === "gameOver";
        set({ screen: "game", sheet: over ? "score" : null });
      },
      erase: () => {
        eraseGame(storage);
        set({ screen: "menu", game: null, refused: null, ...NOTHING_SHOWN });
      },

      act: (action) => {
        const now = tableOf(get());
        if (!now || isBotTurn(now.game)) return false;
        const table = { ...now, going: false };
        return show(table, play(table, action));
      },
      select: (selection) => set({ selection, going: false, notice: null }),
      openSheet: (sheet) => set({ sheet }),
      nextNews: () => set({ news: get().news.slice(1) }),

      setPlanning: (planning) =>
        set({ ...NOTHING_OPEN, planning, notice: null }),
      driveTo: (path) => {
        change(() => withLeg([], path));
        get().startGo();
      },
      addLeg: (path) => change((plan) => withLeg(plan, path)),
      undoLeg: () => change(withoutLastLeg),
      clearPlan: () => change(() => []),
      cutPlan: (index) => change((plan) => cutAfter(plan, index)),
      toggleSleep: (index) => change((plan) => withSleep(plan, index)),
      toggleBuy: (index, highway) =>
        change((plan) => withBuy(plan, index, highway)),

      setAuto: (seat, on) => {
        set({ auto: get().auto.with(seat, on) });
        save();
      },

      startGo: () => {
        const table = tableOf(get());
        const started = table && startGo(table);
        if (!started || started === table) return;
        set({ ...started, ...NOTHING_OPEN, notice: null });
      },
      step: () => {
        const table = tableOf(get());
        if (table) show(table, autoStep(table));
      },
      skipBots: () => {
        for (;;) {
          const { game, step } = get();
          if (!game || !isBotTurn(game)) return;
          step();
          if (get().game === game) return;
        }
      },
    };
  });
}
