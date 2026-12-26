import { describe, expect, it } from "vitest";
import { newMemories } from "../bots/decide.ts";
import { applyAction, createGame, type GameState } from "../engine/index.ts";
import { loadGame, SAVE_KEY, writeGame, type Save } from "./save.ts";
import { memoryStorage } from "./testStorage.ts";

function sample(): Omit<Save, "saveVersion" | "map"> {
  const state = createGame({
    seed: 5,
    players: [
      { name: "Ann", bot: null },
      { name: "Bo", bot: "gearhead" },
    ],
  });
  const { state: next, events } = applyAction(state, {
    type: "chooseStart",
    player: "p0",
    city: "Dallas",
  });
  const log = events!.map((event, id) => ({ id, day: 0, event }));
  const plans = [[{ spot: "Austin", leg: true }], []];
  return { state: next!, bots: newMemories(2), plans, log };
}

/** Saves, then changes the stored save. */
function tampered(change: (save: Record<string, unknown>) => void) {
  const storage = memoryStorage();
  writeGame(storage, sample());
  const save = JSON.parse(storage.getItem(SAVE_KEY)!);
  change(save);
  storage.setItem(SAVE_KEY, JSON.stringify(save));
  return storage;
}

describe("saving", () => {
  it("brings back exactly what was saved", () => {
    const storage = memoryStorage();
    expect(writeGame(storage, sample())).toBe(true);
    const result = loadGame(storage);
    expect(result).toMatchObject({ kind: "ok", save: sample() });
  });

  it("finds nothing in empty storage", () => {
    expect(loadGame(memoryStorage())).toStrictEqual({ kind: "none" });
  });

  it.each<[string, (save: Record<string, unknown>) => void, RegExp]>([
    ["another map", (s) => (s.map = "other"), /map/],
    ["a newer save format", (s) => (s.saveVersion = 7), /version/],
    ["an older save format", (s) => (s.saveVersion = 5), /version/],
    [
      "another game version",
      (s) => ((s.state as { version: number }).version = 1),
      /version/,
    ],
    ["no state", (s) => delete s.state, /read/],
    ["too few bot memories", (s) => (s.bots = []), /read/],
    ["no log", (s) => delete s.log, /read/],
    ["no jobs", (s) => delete (s.state as Partial<GameState>).jobs, /read/],
    ["no rules", (s) => delete (s.state as Partial<GameState>).rules, /read/],
    ["no routes", (s) => delete s.plans, /read/],
    ["a broken route", (s) => (s.plans = [[], null]), /read/],
    ["null bot memories", (s) => (s.bots = [null, null]), /read/],
    [
      "an unknown phase",
      (s) => ((s.state as { phase: { kind: string } }).phase.kind = "lunch"),
      /read/,
    ],
  ])("refuses a save with %s, and keeps it", (_what, change, message) => {
    const storage = tampered(change);
    const stored = storage.getItem(SAVE_KEY);
    const result = loadGame(storage);
    expect(result).toStrictEqual({
      kind: "refused",
      message: expect.stringMatching(message),
    });
    expect(storage.getItem(SAVE_KEY)).toBe(stored);
  });

  it("refuses a save from the train game", () => {
    const storage = tampered((s) => {
      s.saveVersion = 5;
      (s.state as { version: number }).version = 5;
    });
    expect(loadGame(storage)).toStrictEqual({
      kind: "refused",
      message: "The saved game is from another version of the game.",
    });
  });

  it.each(["{ nope", "null", "[]", "7"])("refuses %s", (text) => {
    const storage = memoryStorage();
    storage.setItem(SAVE_KEY, text);
    expect(loadGame(storage).kind).toBe("refused");
  });

  it("reports a browser that will not store", () => {
    const blocked = memoryStorage();
    blocked.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    blocked.getItem = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    expect(writeGame(blocked, sample())).toBe(false);
    expect(loadGame(blocked)).toStrictEqual({ kind: "none" });
  });
});
