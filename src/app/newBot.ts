import { STYLES, type BotStyle } from "../bots/styles.ts";

export const BOT_NAMES: readonly string[] = [
  "Mabel",
  "Otis",
  "Hazel",
  "Big Rig Betty",
  "Diesel Pete",
  "Dusty",
  "Clementine",
  "Gus",
  "Pearl",
  "Iron Ike",
  "Winnie",
  "Jake Brake",
  "Hank",
  "Lottie",
  "Smokey Joe",
  "Juniper",
  "Amos",
  "Ruby",
];

/** A bot with a name nobody at the table has. Its style is kept from players. */
export function newBot(
  taken: readonly string[],
  random: () => number = Math.random,
): { name: string; bot: BotStyle } {
  const pick = <T>(from: readonly T[]): T =>
    from[Math.floor(random() * from.length)]!;
  const used = new Set(taken.map((name) => name.trim().toLowerCase()));
  return {
    name: pick(BOT_NAMES.filter((name) => !used.has(name.toLowerCase()))),
    bot: pick(Object.keys(STYLES) as BotStyle[]),
  };
}
