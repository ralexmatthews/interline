import { createStore } from "zustand/vanilla";
import { decide, newMemories, type BotMemory } from "../bots/decide.ts";
import type { SpotId } from "../data/highwayMap.ts";
import {
  applyAction,
  createGame,
  ownerOf,
  type Action,
  type GameState,
  type PlayerSetup,
} from "../engine/index.ts";
import {
  cutAfter,
  stepsToday,
  withLeg,
  withoutLastLeg,
  withSleep,
  type Plan,
} from "./plan.ts";
import { loadGame, writeGame, type LogEntry } from "./save.ts";
import type { Selection } from "./tokens.ts";
import { floatsFor, viewerOf, type Float } from "./view.ts";

/** Older entries are dropped, so saves stay small. */
const LOG_LIMIT = 400;
const FLOAT_LIMIT = 6;

/** Opens over the board. */
export type Sheet = "jobs" | "shop" | "info" | "score";

export type GameStore = {
  screen: "menu" | "game";
  game: GameState | null;
  bots: BotMemory[];
  /** The route each person has drawn, by seat. */
  plans: Plan[];
  log: LogEntry[];
  /** The latest money to show rising from the board. */
  floats: (Float & { id: number })[];
  selection: Selection | null;
  /** The truck is following its route. */
  going: boolean;
  /** Sets how long to wait before the next automatic action. */
  lastAction: Action["type"] | null;
  sheet: Sheet | null;
  /** Why the last tap did nothing. */
  notice: string | null;
  saveFailed: boolean;
  /** Why the saved game was not loaded. */
  refused: string | null;

  newGame: (players: PlayerSetup[]) => void;
  leave: () => void;
  resume: () => void;
  /** For people. False when refused. */
  act: (action: Action) => boolean;
  select: (selection: Selection | null) => void;
  openSheet: (sheet: Sheet | null) => void;
  addLeg: (path: SpotId[]) => void;
  undoLeg: () => void;
  clearPlan: () => void;
  cutPlan: (index: number) => void;
  toggleSleep: (index: number) => void;
  /** Drives the route up to today's stop. */
  startGo: () => void;
  goStep: () => void;
  botStep: () => void;
  skipBots: () => void;
};

export function isBotTurn(game: GameState): boolean {
  return (
    game.phase.kind !== "gameOver" && game.players[game.current]!.bot !== null
  );
}

const NOTHING_OPEN = { selection: null, going: false, sheet: null } as const;

type View = Pick<GameStore, "selection" | "going" | "sheet">;

/** What stays open after an action. */
function viewAfter(
  { selection, going, sheet }: View,
  before: GameState,
  after: GameState,
  action: Action,
): View {
  if (after.phase.kind === "gameOver")
    return { ...NOTHING_OPEN, sheet: "score" };
  const byPerson = !isBotTurn(before);
  const delivered =
    after.phase.kind === "turn" &&
    before.phase.kind === "turn" &&
    after.phase.buys > before.phase.buys;
  if (byPerson && delivered)
    return { selection: null, going: false, sheet: "shop" };
  if (byPerson && action.type !== "drive") {
    // The shop stays open while there is something left to buy with.
    const buying = after.phase.kind === "turn" && after.phase.buys > 0;
    const kept = sheet === "shop" && buying ? sheet : null;
    return { selection: null, going: false, sheet: kept };
  }
  // A new person sees nothing the last one opened.
  if (viewerOf(before) !== viewerOf(after)) return NOTHING_OPEN;
  if (selection?.kind === "highway" && ownerOf(after, selection.highway))
    return { selection: null, going, sheet };
  return { selection, going, sheet };
}

/** The route shrinks as the truck drives it. Any other drive ends it. */
function planAfter(plan: Plan, action: Action): Plan {
  if (action.type !== "drive" || plan.length === 0) return plan;
  return plan[0]!.spot === action.to ? plan.slice(1) : [];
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
      const { game: state, bots, plans, log } = get();
      if (state)
        set({ saveFailed: !writeGame(storage, { state, bots, plans, log }) });
    };

    const apply = (action: Action, bots: BotMemory[]): boolean => {
      const { game, log, floats, plans } = get();
      const { state, events, error } = applyAction(game!, action);
      if (error) {
        set({ notice: error.message, going: false });
        return false;
      }
      let id = (log.at(-1)?.id ?? -1) + 1;
      const news = events.map((event) => ({ id: id++, day: game!.day, event }));
      let floatId = (floats.at(-1)?.id ?? -1) + 1;
      const money = floatsFor(state, events).map((float) => ({
        ...float,
        id: floatId++,
      }));
      const seat = game!.current;
      set({
        game: state,
        bots,
        plans: plans.with(seat, planAfter(plans[seat]!, action)),
        log: [...log, ...news].slice(-LOG_LIMIT),
        floats: [...floats, ...money].slice(-FLOAT_LIMIT),
        ...viewAfter(get(), game!, state, action),
        lastAction: action.type,
        notice: null,
      });
      save();
      return true;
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
      bots: saved?.bots ?? [],
      plans: saved?.plans ?? [],
      log: saved?.log ?? [],
      floats: [],
      ...NOTHING_OPEN,
      sheet: saved?.state.phase.kind === "gameOver" ? "score" : null,
      lastAction: null,
      notice: null,
      saveFailed: false,
      refused: loaded.kind === "refused" ? loaded.message : null,

      newGame: (players) => {
        set({
          screen: "game",
          game: createGame({ seed: newSeed(), players }),
          bots: newMemories(players.length),
          plans: players.map(() => []),
          log: [],
          floats: [],
          ...NOTHING_OPEN,
          lastAction: null,
          notice: null,
          refused: null,
        });
        save();
      },
      leave: () => set({ screen: "menu", floats: [], ...NOTHING_OPEN }),
      resume: () => {
        const { game } = get();
        if (!game) return;
        const over = game.phase.kind === "gameOver";
        set({ screen: "game", sheet: over ? "score" : null });
      },

      act: (action) => {
        const { game, bots } = get();
        if (!game || isBotTurn(game)) return false;
        set({ going: false });
        return apply(action, bots);
      },
      select: (selection) => set({ selection, going: false, notice: null }),
      openSheet: (sheet) => set({ sheet }),

      addLeg: (path) => change((plan) => withLeg(plan, path)),
      undoLeg: () => change(withoutLastLeg),
      clearPlan: () => change(() => []),
      cutPlan: (index) => change((plan) => cutAfter(plan, index)),
      toggleSleep: (index) => change((plan) => withSleep(plan, index)),

      startGo: () => {
        const { game, plans, going } = get();
        if (!game || isBotTurn(game) || going) return;
        if (stepsToday(game, plans[game.current]!) === 0) return;
        set({ going: true, selection: null, sheet: null, notice: null });
      },
      goStep: () => {
        const { game, plans, bots, going } = get();
        if (!game || !going) return;
        const player = game.players[game.current]!.id;
        const plan = plans[game.current]!;
        const steps = stepsToday(game, plan);
        if (steps === 0) {
          set({ going: false });
          return;
        }
        apply({ type: "drive", player, to: plan[0]!.spot }, bots);
        if (steps === 1) set({ going: false });
      },

      botStep: () => {
        const { game, bots } = get();
        if (!game || !isBotTurn(game)) return;
        const { action, memory } = decide(game, bots[game.current]!);
        apply(action, bots.with(game.current, memory));
      },
      skipBots: () => {
        for (;;) {
          const { game, botStep } = get();
          if (!game || !isBotTurn(game)) return;
          botStep();
          if (get().game === game) return;
        }
      },
    };
  });
}
