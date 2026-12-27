import { expect, it } from "vitest";
import { readName, writeName } from "./name.ts";
import { memoryStorage } from "./testStorage.ts";

it("remembers the last name, if the browser lets it", () => {
  const storage = memoryStorage();
  expect(readName(storage)).toBe("");
  writeName(storage, "Alex");
  expect(readName(storage)).toBe("Alex");
  const refuse = () => {
    throw new Error("blocked");
  };
  const blocked = { ...storage, getItem: refuse, setItem: refuse };
  expect(() => writeName(blocked, "Alex")).not.toThrow();
  expect(readName(blocked)).toBe("");
});
