import type { BotMemory } from "../bots/decide.ts";
import { mapFingerprint } from "../data/railMap.ts";
import type { GameChange, GameState, TicketId } from "../engine/index.ts";

export const SAVE_KEY = "rail-game.save";
const SAVE_VERSION = 2;
const GAME_VERSION: GameState["version"] = 2;

export type LogEntry = { id: number; round: number; change: GameChange };
export type Save = {
  saveVersion: typeof SAVE_VERSION;
  map: string;
  state: GameState;
  /** One for each seat. */
  bots: BotMemory[];
  log: LogEntry[];
  /** The ticket each seat has marked on the board. */
  flags: (TicketId | null)[];
};
export type LoadResult =
  | { kind: "none" }
  | { kind: "ok"; save: Save }
  | { kind: "refused"; message: string };

const refuse = (message: string): LoadResult => ({ kind: "refused", message });
const UNREADABLE = "The saved game could not be read.";
const OTHER_VERSION = "The saved game is from another version of the game.";

function isSave(value: unknown): value is Save {
  const { state, bots, log, flags } = value as Partial<Save>;
  return (
    Array.isArray(state?.players) &&
    typeof state.phase?.kind === "string" &&
    Array.isArray(bots) &&
    bots.length === state.players.length &&
    Array.isArray(log) &&
    Array.isArray(flags) &&
    flags.length === state.players.length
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

/** False when the browser will not store it. */
export function writeGame(
  storage: Storage,
  { state, bots, log, flags }: Omit<Save, "saveVersion" | "map">,
): boolean {
  const save: Save = {
    saveVersion: SAVE_VERSION,
    map: mapFingerprint(),
    state,
    bots,
    log,
    flags,
  };
  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}
