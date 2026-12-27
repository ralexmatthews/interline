import { describe, expect, it } from "vitest";
import { memoryStorage } from "../app/testStorage.ts";
import {
  createSessionStore,
  SESSION_KEY,
  SESSION_MAX_AGE_MS,
} from "./session.ts";

function setup(storage = memoryStorage()) {
  let time = 1_000_000;
  const store = createSessionStore({ storage, now: () => time });
  return { store, storage, wait: (ms: number) => (time += ms) };
}

describe("getting back into a room", () => {
  it("keeps a secret for each place in each room", () => {
    const { store, storage } = setup();
    store.setToken("ABCD", "host", "h");
    store.setToken("ABCD", "seat", "s");
    store.setToken("WXYZ", "seat", "other");
    const again = setup(storage).store;
    expect(again.token("ABCD", "host")).toBe("h");
    expect(again.token("ABCD", "seat")).toBe("s");
    again.dropToken("ABCD", "seat");
    expect(again.token("ABCD", "seat")).toBeNull();
    expect(again.token("ABCD", "host")).toBe("h");
    again.forget("ABCD");
    expect(again.token("ABCD", "host")).toBeNull();
    expect(again.token("WXYZ", "seat")).toBe("other");
  });

  it("remembers the last room until it is forgotten or old", () => {
    const { store, wait } = setup();
    expect(store.last()).toBeNull();
    store.setLast({ kind: "tv", code: "ABCD" });
    expect(store.last()).toEqual({ kind: "tv", code: "ABCD" });
    store.forget("WXYZ");
    expect(store.last()).not.toBeNull();
    store.forget("ABCD");
    expect(store.last()).toBeNull();
    store.setLast({ kind: "seat", code: "ABCD" });
    store.setToken("ABCD", "seat", "s");
    wait(SESSION_MAX_AGE_MS + 1);
    expect(store.last()).toBeNull();
    expect(store.token("ABCD", "seat")).toBeNull();
  });

  it("copes with anything that is stored", () => {
    for (const text of [
      "{",
      "[]",
      "null",
      '{"rooms":5,"last":5}',
      '{"rooms":{"ABCD":{"seat":1,"savedAt":1000000}},"last":{"kind":"x"}}',
    ]) {
      const { store, storage } = setup();
      storage.setItem(SESSION_KEY, text);
      expect(store.token("ABCD", "seat")).toBeNull();
      expect(store.last()).toBeNull();
      store.setToken("ABCD", "seat", "s");
      expect(store.token("ABCD", "seat")).toBe("s");
    }
  });

  it("lasts as long as the page when nothing can be stored", () => {
    const refuse = () => {
      throw new Error("no");
    };
    const { store } = setup({
      ...memoryStorage(),
      getItem: refuse,
      setItem: refuse,
    });
    store.setToken("ABCD", "seat", "s");
    store.setLast({ kind: "seat", code: "ABCD" });
    expect(store.token("ABCD", "seat")).toBe("s");
    expect(store.last()).toEqual({ kind: "seat", code: "ABCD" });
  });
});
