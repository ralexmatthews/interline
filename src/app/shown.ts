import type { HighwayId, SpotId } from "../data/highwayMap.ts";
import {
  ownerOf,
  type Action,
  type GameEvent,
  type GameState,
} from "../engine/index.ts";
import type { Plan } from "./plan.ts";
import type { LogEntry } from "./save.ts";
import { isBotTurn } from "./table.ts";
import type { Selection } from "./tokens.ts";
import { floatsFor, viewerOf, type Float } from "./view.ts";

const FLOAT_LIMIT = 6;

/** Opens over the board. */
export type Sheet = "jobs" | "shop" | "info" | "score";

const BIG_NEWS = ["soldOut", "runStarted", "runFinished"] as const;
/** What leads to the end of the game. */
export type News = Extract<GameEvent, { kind: (typeof BIG_NEWS)[number] }>;
const isNews = (event: GameEvent): event is News =>
  (BIG_NEWS as readonly string[]).includes(event.kind);

/** What is on the screen besides the game itself. */
export type Shown = {
  /** The latest money to show rising from the board. */
  floats: (Float & { id: number })[];
  /** Shown in large words over the board, one at a time. */
  news: News[];
  selection: Selection | null;
  sheet: Sheet | null;
  /** The person is drawing their route, so taps on the map add to it. */
  planning: boolean;
};

/**
 * What the board and everything around it show and press. A game played here
 * and an online one each have their own store with this shape, so the screens
 * do not know the difference.
 */
export type Play = Shown & {
  game: GameState | null;
  /** The seat this device plays online. Null when all are played here, and on
   * a TV. */
  seat: number | null;
  /** By seat. Online, only this device's own are known. */
  plans: Plan[];
  auto: boolean[];
  /** The truck is following its route. */
  going: boolean;
  log: LogEntry[];
  /** Why the last tap did nothing. */
  notice: string | null;
  saveFailed: boolean;

  leave: () => void;
  /** For people. False when refused. */
  act: (action: Action) => boolean;
  select: (selection: Selection | null) => void;
  openSheet: (sheet: Sheet | null) => void;
  nextNews: () => void;
  setPlanning: (on: boolean) => void;
  /** Drives this way now, in place of any route there was. What is too far for
   * today stays as the route. */
  driveTo: (path: SpotId[]) => void;
  addLeg: (path: SpotId[]) => void;
  undoLeg: () => void;
  clearPlan: () => void;
  cutPlan: (index: number) => void;
  toggleSleep: (index: number) => void;
  toggleBuy: (index: number, highway: HighwayId) => void;
  setAuto: (seat: number, on: boolean) => void;
  /** Drives the route up to today's stop. */
  startGo: () => void;
  /** Null online, where everyone watches the bots together. */
  skipBots: (() => void) | null;
};

export const NOTHING_OPEN = {
  selection: null,
  sheet: null,
  planning: false,
} as const;
export const NOTHING_SHOWN: Shown = { ...NOTHING_OPEN, floats: [], news: [] };

type Open = Pick<Shown, "selection" | "sheet" | "planning">;
/** `going` is whether the truck was following its route. */
export type Before = { game: GameState; going: boolean; seat: number | null };

/** What driving alone can lead to. Every other action has an event too. */
const FROM_DRIVING: readonly GameEvent["kind"][] = ["delivered", "runFinished"];

function openAfter(
  { selection, sheet, planning }: Open,
  { game: before, going, seat }: Before,
  after: GameState,
  events: readonly GameEvent[],
): Open {
  if (after.phase.kind === "gameOver")
    return { ...NOTHING_OPEN, sheet: "score" };
  if (!isBotTurn(before)) {
    // There may be a new job to take before going on.
    const { delivered } = before.players[before.current]!;
    if (after.players[before.current]!.delivered > delivered)
      return NOTHING_OPEN;
    // Shows where a new job goes.
    const taken = events.find((event) => event.kind === "pickedUp");
    if (taken) {
      const { from, to } = taken.job;
      return { ...NOTHING_OPEN, selection: { kind: "trip", from, to } };
    }
    // While going, it is auto drive that ends the day. What is open stays open.
    if (!going && events.some(({ kind }) => !FROM_DRIVING.includes(kind)))
      return NOTHING_OPEN;
  }
  // A new person sees nothing the last one opened.
  if (seat === null && viewerOf(before) !== viewerOf(after))
    return NOTHING_OPEN;
  if (selection?.kind === "highway" && ownerOf(after, selection.highway))
    return { selection: null, sheet, planning };
  return { selection, sheet, planning: planning && !isBotTurn(after) };
}

/** What shows once these events have changed the game. */
export function shownAfter(
  shown: Shown,
  before: Before,
  after: GameState,
  events: GameEvent[],
): Shown {
  const { floats, news } = shown;
  let id = (floats.at(-1)?.id ?? -1) + 1;
  const money = floatsFor(after, events).map((float) => ({
    ...float,
    id: id++,
  }));
  return {
    ...openAfter(shown, before, after, events),
    floats: [...floats, ...money].slice(-FLOAT_LIMIT),
    // The final score says it all.
    news:
      after.phase.kind === "gameOver"
        ? []
        : [...news, ...events.filter(isNews)],
  };
}
