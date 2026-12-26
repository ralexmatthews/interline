import {
  DEFAULT_RULES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  nextInt,
  type RngState,
  type Rules,
} from "../engine/index.ts";
import { playGame, type GameRecord } from "./play.ts";
import { summarize, type Spread, type Summary } from "./stats.ts";
import { STYLES, type BotStyle } from "./styles.ts";

const USAGE = "pnpm sim players=4 games=200 seed=1 [rule=number ...]";
const ruleNames = Object.keys(DEFAULT_RULES);

function fail(message: string): never {
  console.error(`${message}\nUsage: ${USAGE}`);
  process.exit(1);
}

function parse(args: string[]) {
  const run = { players: 4, games: 200, seed: 1 };
  const rules: Record<string, number> = {};
  for (const arg of args) {
    const [name = "", text = ""] = arg.split("=");
    const value = Number(text);
    const target = Object.hasOwn(run, name)
      ? (run as Record<string, number>)
      : ruleNames.includes(name)
        ? rules
        : fail(
            `Unknown name "${name}". Valid names: ` +
              [...Object.keys(run), ...ruleNames].join(", "),
          );
    if (text === "" || !Number.isFinite(value))
      fail(`"${arg}" needs a number.`);
    target[name] = value;
  }
  const { players, games, seed } = run;
  if (
    !Number.isInteger(players) ||
    players < MIN_PLAYERS ||
    players > MAX_PLAYERS
  )
    fail(`players must be ${MIN_PLAYERS} to ${MAX_PLAYERS}.`);
  if (!Number.isInteger(games) || games < 1) fail("games must be at least 1.");
  if (!Number.isInteger(seed)) fail("seed must be a whole number.");
  return { ...run, rules: rules as Partial<Rules> };
}

/** Each game gets its own seed. Styles take turns, in a random order. */
function playMany({ players, games, seed, rules }: ReturnType<typeof parse>) {
  const names = Object.keys(STYLES) as BotStyle[];
  let rng: RngState = seed >>> 0;
  const roll = (below: number) => {
    const [value, next] = nextInt(rng, below);
    rng = next;
    return value;
  };
  return Array.from({ length: games }, (_, game): GameRecord => {
    const gameSeed = roll(2 ** 32);
    const styles = Array.from(
      { length: players },
      (_seat, i) => names[(i + game) % names.length]!,
    );
    for (let i = players - 1; i > 0; i--) {
      const j = roll(i + 1);
      [styles[i], styles[j]] = [styles[j]!, styles[i]!];
    }
    return playGame({ seed: gameSeed, styles, rules });
  });
}

const round = (value: number) => Math.round(value).toLocaleString("en-US");
const range = ({ p10, p50, p90 }: Spread, unit = "") =>
  [p10, p50, p90].map((value) => unit + round(value)).join(" / ");

function report(summary: Summary): string {
  const rows = (Object.keys(STYLES) as BotStyle[]).flatMap((name) => {
    const style = summary.styles[name];
    if (!style) return [];
    const win = style.winVsFair.toFixed(2);
    return `  ${name.padEnd(12)} win/fair ${win}  score $${round(style.score)}  upgrades ${style.upgrades.toFixed(1)}`;
  });
  return [
    `finished          ${(100 * summary.finished).toFixed(1)}%`,
    "10th / middle / 90th of 100 games:",
    `  days            ${range(summary.days)}`,
    `  sold out on     ${range(summary.soldOut)}`,
    `  winner          ${range(summary.winner, "$")}`,
    `  last place      ${range(summary.last, "$")}`,
    "average:",
    `  highways        ${summary.winnerHighways.toFixed(1)} for the winner, ${summary.lastHighways.toFixed(1)} for last place`,
    `  jobs            ${summary.jobs.toFixed(1)}`,
    `  paid for nights $${round(summary.toRivals)} to rivals, $${round(summary.toBank)} to the bank`,
    "styles:",
    ...rows,
  ].join("\n");
}

const options = parse(process.argv.slice(2));
const started = performance.now();
const summary = summarize(playMany(options));
const seconds = (performance.now() - started) / 1000;

const { players, games, seed, rules } = options;
const changed = Object.entries(rules).map(
  ([name, value]) => `${name}=${value}`,
);
console.log(
  [`players=${players} games=${games} seed=${seed}`, ...changed].join(" "),
);
console.log(report(summary));
console.log(`time ${seconds.toFixed(1)}s`);
