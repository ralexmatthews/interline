import type { BotMemory } from "../bots/decide.ts";
import { mapFingerprint } from "../data/highwayMap.ts";
import type { GameEvent, GameState } from "../engine/index.ts";
import type { Plan } from "./plan.ts";

export const SAVE_KEY = "interline.save";
const SAVE_VERSION = 1;
export const GAME_VERSION: GameState["version"] = 2;

export type LogEntry = { id: number; day: number; event: GameEvent };
export type Save = {
  saveVersion: typeof SAVE_VERSION;
  map: string;
  state: GameState;
  /** One for each seat. */
  bots: BotMemory[];
  /** The route each seat has drawn. */
  plans: Plan[];
  /** Who has auto drive on, by seat. Missing in older saves. */
  auto?: boolean[];
  log: LogEntry[];
};
export type LoadResult =
  | { kind: "none" }
  | { kind: "ok"; save: Save }
  | { kind: "refused"; message: string };

const refuse = (message: string): LoadResult => ({ kind: "refused", message });
const UNREADABLE = "The saved game could not be read.";
const OTHER_VERSION = "The saved game is from another version of the game.";

const PHASES: Record<GameState["phase"]["kind"], true> = {
  chooseStart: true,
  turn: true,
  gameOver: true,
};

const isObject = (value: unknown): boolean =>
  typeof value === "object" && value !== null;

/** Checks what the app cannot start without, not every field. */
function isSave(value: unknown): value is Save {
  const { state, bots, plans, log } = value as Partial<Save>;
  return (
    Array.isArray(state?.players) &&
    Object.hasOwn(PHASES, String(state.phase?.kind)) &&
    isObject(state.jobs) &&
    isObject(state.owners) &&
    isObject(state.rules) &&
    Array.isArray(bots) &&
    bots.length === state.players.length &&
    bots.every(isObject) &&
    Array.isArray(plans) &&
    plans.length === state.players.length &&
    plans.every(Array.isArray) &&
    Array.isArray(log)
  );
}

export function loadGame(storage: Storage): LoadResult {
  let text: string | null;
  try {
    text = storage.getItem(SAVE_KEY);
  } catch {
    return { kind: "none" };
  }
  if (text === null) return { kind: "none" };

  let save: Partial<Save> | null;
  try {
    save = JSON.parse(text);
  } catch {
    return refuse(UNREADABLE);
  }
  if (typeof save !== "object" || save === null || Array.isArray(save))
    return refuse(UNREADABLE);
  if (save.saveVersion !== SAVE_VERSION) return refuse(OTHER_VERSION);
  if (save.map !== mapFingerprint())
    return refuse("The map has changed since this game was saved.");
  if (!isSave(save)) return refuse(UNREADABLE);
  if (save.state.version !== GAME_VERSION) return refuse(OTHER_VERSION);
  return { kind: "ok", save };
}

export function eraseGame(storage: Storage): void {
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    // Then nothing could be saved either.
  }
}

/** False when the browser will not store it. */
export function writeGame(
  storage: Storage,
  { state, bots, plans, auto, log }: Omit<Save, "saveVersion" | "map">,
): boolean {
  const save: Save = {
    saveVersion: SAVE_VERSION,
    map: mapFingerprint(),
    state,
    bots,
    plans,
    auto,
    log,
  };
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}
