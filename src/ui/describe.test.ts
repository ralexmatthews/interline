import { expect, it } from "vitest";
import type { LogEntry } from "../app/save.ts";
import { STRETCHES } from "../data/highwayMap.ts";
import type { GameEvent } from "../engine/index.ts";
import { newGame } from "../engine/testUtils.ts";
import { describeEvent, inPlace, listOf, newestFirst } from "./describe.ts";

it("names a dot by the places around it", () => {
  const stretch = STRETCHES.find(({ spots }) => spots.length > 2)!;
  const { spots } = stretch;
  expect(inPlace(spots[1]!)).toBe(`between ${spots[0]} and ${spots.at(-1)}`);
  expect(inPlace("Denver")).toBe("in Denver");
});

it("makes lists", () => {
  expect(listOf(["a"])).toBe("a");
  expect(listOf(["a", "b", "c"])).toBe("a, b and c");
  expect(listOf(["a", "b"], "or")).toBe("a or b");
});

it("describes a shared win", () => {
  const event: GameEvent = { kind: "gameOver", winners: ["p0", "p1"] };
  expect(describeEvent(event, newGame())).toBe("P0 and P1 share the win");
});

it("puts the newest day first, under its heading", () => {
  const day = (player: string, n: number): GameEvent => ({
    kind: "day",
    player,
    day: n,
  });
  const events: GameEvent[] = [
    { kind: "started", player: "p0", city: "Denver" },
    day("p0", 1),
    { kind: "soldOut" },
    { kind: "runStarted", player: "p0", to: "New York" },
    day("p1", 1),
  ];
  const log: LogEntry[] = events.map((event, id) => ({ id, day: 1, event }));
  expect(newestFirst(log).map(({ id }) => id)).toEqual([4, 1, 3, 2, 0]);
});
