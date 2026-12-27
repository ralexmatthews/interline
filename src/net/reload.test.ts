import { expect, it } from "vitest";
import { memoryStorage } from "../app/testStorage.ts";
import { mayReload } from "./reload.ts";

it("reloads twice in a row at most, and never without counting", () => {
  const storage = memoryStorage();
  const minute = 60_000;
  expect(mayReload(storage, 0)).toBe(true);
  expect(mayReload(storage, 1)).toBe(true);
  expect(mayReload(storage, 2)).toBe(false);
  expect(mayReload(storage, 5 * minute)).toBe(true);
  const blocked = {
    ...memoryStorage(),
    setItem: () => {
      throw new Error("no");
    },
  };
  expect(mayReload(blocked, 0)).toBe(false);
});
