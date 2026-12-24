import {
  DEFAULT_RULES,
  nextInt,
  UPGRADES,
  type RngState,
  type Rules,
} from "../engine/index.ts";
import { playGame, type GameRecord } from "./play.ts";
import { summarize, type Summary } from "./stats.ts";
import { STYLES, type BotStyle } from "./styles.ts";

const USAGE = "pnpm sim players=4 games=200 seed=1 [rule=number ...]";

const ruleNames = Object.entries(DEFAULT_RULES)
  .filter(([, value]) => typeof value === "number")
  .map(([name]) => name);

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
  if (![2, 3, 4, 5, 6].includes(players)) fail("players must be 2 to 6.");
  if (!Number.isInteger(games) || games < 1) fail("games must be at least 1.");
  if (!Number.isInteger(seed)) fail("seed must be a whole number.");
  return { ...run, rules: rules as Partial<Rules> };
}

/** Each game gets its own seed and a random style per seat. */
function playMany({ players, games, seed, rules }: ReturnType<typeof parse>) {
  const names = Object.keys(STYLES) as BotStyle[];
  let rng: RngState = seed >>> 0;
  const roll = (below: number) => {
    const [value, next] = nextInt(rng, below);
    rng = next;
    return value;
  };
  return Array.from({ length: games }, (): GameRecord => {
    const gameSeed = roll(2 ** 32);
    const styles = Array.from(
      { length: players },
      () => names[roll(names.length)]!,
    );
    return playGame({ seed: gameSeed, styles, rules });
  });
}

function report(summary: Summary): string {
  const { rounds, styles, firstConnectedWins, firstUpgrades } = summary;
  const connectors = `win/fair ${firstConnectedWins.toFixed(2)}`;
  const upgrades = UPGRADES.flatMap((name) => {
    const first = firstUpgrades[name];
    if (!first) return [];
    const share = `${(100 * first.share).toFixed(0)}%`;
    return `  ${name.padEnd(12)} win/fair ${first.winVsFair.toFixed(2)}  bought by ${share}`;
  });
  const rows = (Object.keys(STYLES) as BotStyle[]).flatMap((name) => {
    const style = styles[name];
    if (!style) return [];
    const win = style.winVsFair.toFixed(2);
    return `  ${name.padEnd(12)} win/fair ${win}  score ${style.score.toFixed(1)}`;
  });
  return [
    `rounds p10/p50/p90  ${rounds.p10}/${rounds.p50}/${rounds.p90}`,
    `never finished      ${(100 * summary.unfinished).toFixed(1)}%`,
    "per player:",
    `  score   ${summary.score.toFixed(1)}`,
    `  loads   ${summary.loads.toFixed(1)}`,
    `  tracks  ${summary.tracks.toFixed(1)}`,
    `  regions ${summary.regions.toFixed(2)}`,
    `first to connect    ${Number.isNaN(firstConnectedWins) ? "none" : connectors}`,
    "first upgrade:",
    ...upgrades,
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
