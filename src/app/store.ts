import { createStore } from "zustand/vanilla";
import { decide, newMemories, type BotMemory } from "../bots/decide.ts";
import type { HighwayId, SpotId } from "../data/highwayMap.ts";
import {
  applyAction,
  checkAction,
  createGame,
  nightsAt,
  ownerOf,
  type Action,
  type GameEvent,
  type GameState,
  type Night,
  type PlayerSetup,
} from "../engine/index.ts";
import {
  autoNight,
  cutAfter,
  stepsToday,
  withBuy,
  withLeg,
  withoutBuy,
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

const BIG_NEWS = ["soldOut", "runStarted", "runFinished"] as const;
/** What leads to the end of the game. */
export type News = Extract<GameEvent, { kind: (typeof BIG_NEWS)[number] }>;
const isNews = (event: GameEvent): event is News =>
  (BIG_NEWS as readonly string[]).includes(event.kind);

export type GameStore = {
  screen: "menu" | "game";
  game: GameState | null;
  bots: BotMemory[];
  /** The route each person has drawn, by seat. */
  plans: Plan[];
  /** Whose turns drive their route and end the day by themselves, by seat. */
  auto: boolean[];
  log: LogEntry[];
  /** The latest money to show rising from the board. */
  floats: (Float & { id: number })[];
  /** Shown in large words over the board, one at a time. */
  news: News[];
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
  nextNews: () => void;
  addLeg: (path: SpotId[]) => void;
  undoLeg: () => void;
  clearPlan: () => void;
  cutPlan: (index: number) => void;
  toggleSleep: (index: number) => void;
  toggleBuy: (index: number, highway: HighwayId) => void;
  setAuto: (seat: number, on: boolean) => void;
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
  // There may be a new job to take before going on.
  const { delivered } = before.players[before.current]!;
  if (byPerson && after.players[before.current]!.delivered > delivered)
    return NOTHING_OPEN;
  // While going, it is auto drive that ends the day. What is open stays open.
  if (byPerson && action.type !== "drive" && !going) return NOTHING_OPEN;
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

/** The night auto drive takes where the truck is. Null when it is off, the
 * route is done, or the player has to choose whom to pay. */
function nightToTake({ game, auto, plans }: GameStore): Night | null {
  const { current, phase, players } = game!;
  if (!auto[current] || plans[current]!.length === 0) return null;
  if (phase.kind !== "turn") return null;
  const { id, at } = players[current]!;
  return autoNight(nightsAt(game!, id, at!));
}

/** Whether a turn has just begun that auto drive should play. */
function autoStarts(
  before: GameState,
  after: GameState,
  auto: readonly boolean[],
  plans: readonly Plan[],
): boolean {
  const { current, day, phase } = after;
  const begun = current !== before.current || day !== before.day;
  return (
    begun &&
    phase.kind === "turn" &&
    !isBotTurn(after) &&
    auto[current]! &&
    plans[current]!.length > 0
  );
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

    const apply = (action: Action, bots: BotMemory[]): boolean => {
      const { game, log, floats, news, plans, auto } = get();
      const { state, events, error } = applyAction(game!, action);
      if (error) {
        set({ notice: error.message, going: false });
        return false;
      }
      let id = (log.at(-1)?.id ?? -1) + 1;
      const entries = events.map((event) => ({
        id: id++,
        day: game!.day,
        event,
      }));
      let floatId = (floats.at(-1)?.id ?? -1) + 1;
      const money = floatsFor(state, events).map((float) => ({
        ...float,
        id: floatId++,
      }));
      const seat = game!.current;
      const view = viewAfter(get(), game!, state, action);
      const going =
        action.type === "endDay"
          ? autoStarts(game!, state, auto, plans)
          : view.going;
      set({
        game: state,
        bots,
        plans: plans.map((plan, i) => {
          const now = i === seat ? planAfter(plan, action) : plan;
          return action.type === "buyHighway"
            ? withoutBuy(now, action.highway)
            : now;
        }),
        log: [...log, ...entries].slice(-LOG_LIMIT),
        floats: [...floats, ...money].slice(-FLOAT_LIMIT),
        // The final score says it all.
        news:
          state.phase.kind === "gameOver"
            ? []
            : [...news, ...events.filter(isNews)],
        ...view,
        going,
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
      auto: (saved?.plans ?? []).map((_, seat) => saved?.auto?.[seat] === true),
      log: saved?.log ?? [],
      floats: [],
      news: [],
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
          auto: players.map(() => false),
          log: [],
          floats: [],
          news: [],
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
      nextNews: () => set({ news: get().news.slice(1) }),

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
        const { game, plans, going } = get();
        if (!game || isBotTurn(game) || going) return;
        if (stepsToday(game, plans[game.current]!) === 0) return;
        set({
          going: true,
          selection: null,
          sheet: null,
          notice: null,
          lastAction: null,
        });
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
        const { spot, buy } = plan[0]!;
        apply({ type: "drive", player, to: spot }, bots);
        if (steps > 1) return;
        let why: string | undefined;
        if (buy) {
          const action: Action = { type: "buyHighway", player, highway: buy };
          why = checkAction(get().game!, action)?.message;
          if (why === undefined) apply(action, bots);
        }
        if (!get().going) {
          if (why) set({ notice: why });
          return;
        }
        // Today's driving is done. Auto drive sleeps if there is more to go.
        const night = nightToTake(get());
        if (night)
          apply({ type: "endDay", player, highway: night.highway }, bots);
        else set({ going: false, notice: why ?? null });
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
