import { CITIES, distance, type CityId } from "../data/highwayMap.ts";
import { checkSeed, nextFloat, nextInt, type RngState } from "./rng.ts";
import { DEFAULT_RULES, usualPay, type Rules } from "./rules.ts";
import type { GameState, Job, Player } from "./types.ts";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
const ROUND_TO = 100;

export type PlayerSetup = { name: string; bot: string | null };

/** A job from `from` to a random other city. */
export function drawJob(
  rules: Rules,
  from: CityId,
  rng: RngState,
): [Job, RngState] {
  const others = CITIES.filter((city) => city !== from);
  const [index, afterCity] = nextInt(rng, others.length);
  const to = others[index]!;
  const [roll, next] = nextFloat(afterCity);
  const share = 1 + rules.payVaries * (2 * roll - 1);
  const exact = usualPay(rules, distance(from, to)) * share;
  return [{ from, to, pay: Math.round(exact / ROUND_TO) * ROUND_TO }, next];
}

/** Every city gets a job. Only once all players have picked a city, so that
 * nobody can pick one for its job. */
export function dealJobs(draft: GameState): void {
  for (const city of CITIES)
    [draft.jobs[city], draft.rng] = drawJob(draft.rules, city, draft.rng);
}

export function createGame(options: {
  seed: number;
  players: PlayerSetup[];
  rules?: Partial<Rules>;
  /** The seat that goes first. Drawn from the seed when left out. */
  first?: number;
}): GameState {
  const { seed } = options;
  checkSeed(seed);
  const seats = options.players.length;
  if (seats < MIN_PLAYERS || seats > MAX_PLAYERS)
    throw new RangeError(`The game does not work with ${seats} players`);
  const overrides = Object.entries(options.rules ?? {}).filter(
    ([, value]) => value !== undefined,
  );
  const rules: Rules = {
    ...DEFAULT_RULES,
    ...(Object.fromEntries(overrides) as Partial<Rules>),
  };
  const players = options.players.map(({ name, bot }, i): Player => ({
    id: `p${i}`,
    name,
    bot,
    cash: rules.startingCash,
    at: null,
    job: null,
    runTo: null,
    upgrades: [],
    delivered: 0,
    ledger: {
      jobs: 0,
      nightsReceived: 0,
      nightsPaid: 0,
      prize: 0,
      highways: 0,
      upgrades: 0,
    },
  }));
  const [drawn, rng] = nextInt(seed >>> 0, seats);
  const first = options.first ?? drawn;
  return {
    version: 2,
    seed,
    rng,
    rules,
    players,
    first,
    current: first,
    day: 0,
    phase: { kind: "chooseStart" },
    owners: {},
    jobs: {},
    finishedBy: null,
  };
}
