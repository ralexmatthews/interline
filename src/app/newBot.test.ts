import { expect, it } from "vitest";
import { STYLES } from "../bots/styles.ts";
import { BOT_NAMES, newBot } from "./newBot.ts";

const rolls = Array.from({ length: 100 }, (_, i) => i / 100);

it("can pick every style, and gives none of them away", () => {
  const bots = rolls.map((roll) => newBot([], () => roll));
  expect(new Set(bots.map(({ bot }) => bot))).toEqual(
    new Set(Object.keys(STYLES)),
  );
  for (const name of BOT_NAMES)
    expect(name).not.toMatch(/balanced|compact|sprawl|haul|loop/i);
});

it("never repeats a name at the table", () => {
  for (const roll of rolls) {
    const names = ["  mabel "];
    for (let seat = 0; seat < 5; seat++)
      names.push(newBot(names, () => roll).name);
    const seen = names.map((name) => name.trim().toLowerCase());
    expect(new Set(seen).size).toBe(6);
  }
});

it("has names that fit the name box", () => {
  for (const name of BOT_NAMES) expect(name.length).toBeLessThanOrEqual(14);
});
