import {
  CITIES,
  distance,
  distancesFrom,
  HIGHWAYS,
  highwayAt,
  isCity,
  numberOf,
  SPOT_IDS,
  spotAt,
  type CityId,
  type HighwayId,
  type SpotId,
} from "../data/highwayMap.ts";
import {
  allSold,
  highwayPrice,
  highwaysOf,
  mayBuy,
  nextInt,
  nightsAt,
  ownerOf,
  rangeWith,
  RUN_ENDS,
  scoreOf,
  unsold,
  UPGRADES,
  upgradePrice,
  type Action,
  type GameState,
  type Player,
  type Upgrade,
} from "../engine/index.ts";
import { shortestPath, stopToday } from "./driving.ts";
import { STYLES, type BotStyle } from "./styles.ts";
import { trafficOn } from "./traffic.ts";

/** What a bot keeps in mind between actions. */
export type BotMemory = {
  /** Where it is driving to: for a job, a cannonball run, or to buy. */
  goal: SpotId | null;
  /** Today's drive. Null until it is planned. */
  path: SpotId[] | null;
  /** It goes to `goal` to sleep there and buy. */
  toBuy: boolean;
};

const FRESH: BotMemory = { goal: null, path: null, toBuy: false };

export const newMemories = (seats: number): BotMemory[] =>
  Array.from({ length: seats }, () => FRESH);

/** Dots of a job's time that go to stopping, so short jobs do not win. */
const STOP_DOTS = 1.5;
/** Cash kept back for nights. */
const RESERVE = 5000;
/** What an upgrade is worth, less its price. */
const UPGRADE_WORTH = 30_000;
/** What a cheap highway is worth to a bot that likes them. */
const CHEAP_WORTH = 18_000;
/** No highway is worth more than this, less its price. */
const MOST_WORTH = 40_000;
/** Nights a day spent or paid for on a highway, for its share of traffic. */
const NIGHTS_FOR_TRAFFIC = 3.6;
/** Added near the end, so that the last highways get sold. */
const LATE_WORTH = 10_000;
/** About how many days a game still has when nothing is sold, and at the end. */
const DAYS = { start: 45, end: 5 };
/** Share of highways sold when the end is near. */
const LATE = 0.8;

const styleOf = ({ bot }: Player) =>
  STYLES[bot as BotStyle] ?? STYLES.allrounder;
const soldShare = (state: GameState): number =>
  1 - unsold(state).length / HIGHWAYS.size;

/** The city whose job earns the most for each dot, with the drive there. */
function bestJob(
  state: GameState,
  player: Player,
): { city: CityId; perDot: number } {
  const away = distancesFrom(player.at!);
  let city: CityId = CITIES[0]!;
  let perDot = -Infinity;
  for (const from of CITIES) {
    const { to, pay } = state.jobs[from]!;
    const dots = away[numberOf(from)]! + distance(from, to) + STOP_DOTS;
    if (pay / dots > perDot) [city, perDot] = [from, pay / dots];
  }
  return { city, perDot };
}

/** Winning, if the prize for a run came now. */
function shouldRun(state: GameState, player: Player): boolean {
  if (!allSold(state) || state.finishedBy) return false;
  const mine = scoreOf(state, player.id) + state.rules.cannonballPrize;
  return state.players.every(({ id }) => mine >= scoreOf(state, id));
}

/** The upgrade it is time to buy, or to save up for. */
function upgradeDue(state: GameState, player: Player): Upgrade | null {
  const upgrade = UPGRADES.find((u) => !player.upgrades.includes(u));
  // Near the end one no longer pays for itself.
  if (!upgrade || soldShare(state) >= LATE) return null;
  const after = styleOf(player).upgradesAfter[player.upgrades.length]!;
  return highwaysOf(state, player.id).length >= after ? upgrade : null;
}

/** What owning a highway is worth to a bot, less its price. */
function highwayWorth(state: GameState, player: Player, id: HighwayId): number {
  const { rules } = state;
  const price = highwayPrice(rules, id);
  if (player.cash < price + RESERVE) return 0;
  const sold = soldShare(state);
  const late = sold >= LATE ? LATE_WORTH : 0;
  const owned = highwaysOf(state, player.id).length;
  if (styleOf(player).picks(owned) === "cheap")
    return CHEAP_WORTH - price + late;
  const days = DAYS.end + (DAYS.start - DAYS.end) * (1 - sold);
  const nights = NIGHTS_FOR_TRAFFIC * trafficOn(id) * days;
  const gain = rules.scorePerHighway + nights * rules.nightPrice + late;
  return Math.min(MOST_WORTH, gain - price);
}

type Purchase = { action: Action; worth: number };

/** The best thing to buy by stopping at a spot tonight. */
function bestBuyAt(
  state: GameState,
  player: Player,
  at: SpotId,
): Purchase | null {
  if (!mayBuy(state.rules, player.delivered)) return null;
  const { id } = player;
  const upgrade = upgradeDue(state, player);
  if (upgrade) {
    // Until it can pay for that, it saves.
    const price = upgradePrice(state.rules, upgrade);
    if (!isCity(at) || player.cash < price + RESERVE) return null;
    const action: Action = { type: "buyUpgrade", player: id, upgrade };
    return { action, worth: UPGRADE_WORTH };
  }
  let best: Purchase | null = null;
  for (const highway of spotAt(at).highways) {
    if (ownerOf(state, highway) !== null) continue;
    const worth = highwayWorth(state, player, highway);
    if (worth > (best?.worth ?? 0))
      best = { action: { type: "buyHighway", player: id, highway }, worth };
  }
  return best;
}

/** What can be bought by stopping at each spot is worth, by its number. */
function worthOfStops(state: GameState, player: Player): Map<number, number> {
  const stops = new Map<number, number>();
  if (state.phase.kind !== "turn" || state.phase.bought) return stops;
  if (!mayBuy(state.rules, player.delivered)) return stops;
  const add = (spot: SpotId, worth: number) => {
    const n = numberOf(spot);
    if (worth > (stops.get(n) ?? 0)) stops.set(n, worth);
  };
  if (upgradeDue(state, player)) {
    for (const city of CITIES)
      add(city, bestBuyAt(state, player, city)?.worth ?? 0);
    return stops;
  }
  for (const id of unsold(state)) {
    const worth = highwayWorth(state, player, id);
    for (const spot of highwayAt(id).pieces.flat()) add(spot, worth);
  }
  return stops;
}

/** Where to go only to buy, if that beats `perDot` from driving. */
function bestStop(
  state: GameState,
  player: Player,
  stops: Map<number, number>,
  left: number,
  perDot: number,
): SpotId | null {
  const away = distancesFrom(player.at!);
  const range = rangeWith(state.rules, player.upgrades);
  let best: SpotId | null = null;
  let most = perDot;
  for (const [spot, worth] of stops) {
    const dots = away[spot]!;
    // Stopping ends the day, so what is left of it is lost.
    const spent = dots <= left ? left : dots + range / 2;
    if (worth / (spent + 1) <= most) continue;
    most = worth / (spent + 1);
    best = SPOT_IDS[spot]!;
  }
  return best;
}

/** Free if it can be, then the bank, then the poorest rival. */
function sleep(state: GameState, player: Player): Action {
  const rank = (to: string | null) =>
    to === player.id ? -2 : to === null ? -1 : scoreOf(state, to);
  const [night] = nightsAt(state, player.id, player.at!).toSorted(
    (a, b) => rank(a.to) - rank(b.to),
  );
  return { type: "endDay", player: player.id, highway: night!.highway };
}

/** Cities near most others, for a start. No jobs are out yet when picking. */
const HOMES: CityId[] = CITIES.map((city) => ({
  city,
  far: CITIES.reduce((sum, other) => sum + distance(city, other), 0),
}))
  .sort((a, b) => a.far - b.far)
  .slice(0, CITIES.length / 2)
  .map(({ city }) => city);

/** One action for the current player. The same input gives the same answer. */
export function decide(
  state: GameState,
  memory: BotMemory,
): { action: Action; memory: BotMemory } {
  const player = state.players[state.current]!;
  const { id, at, job, runTo } = player;
  if (state.phase.kind === "chooseStart") {
    // Rivals are somewhere else, so they do not race for the same jobs.
    const taken = new Set(state.players.map((p) => p.at));
    const free = HOMES.filter((city) => !taken.has(city));
    const [index] = nextInt(state.rng + state.current, free.length);
    const city = free[index]!;
    return { action: { type: "chooseStart", player: id, city }, memory: FRESH };
  }
  if (state.phase.kind !== "turn") throw new Error("The game is over.");
  const { left, bought } = state.phase;
  const buyHere = () =>
    bought || state.finishedBy ? null : bestBuyAt(state, player, at!);

  if (memory.toBuy && memory.goal === at) {
    const buy = buyHere();
    // A rival may have been faster.
    return buy ? { action: buy.action, memory: FRESH } : decide(state, FRESH);
  }

  let goal = job?.to ?? runTo ?? memory.goal;
  let { path, toBuy } = memory;
  const stops =
    path === null && !state.finishedBy
      ? worthOfStops(state, player)
      : undefined;
  if (!job && !runTo) {
    if (shouldRun(state, player)) {
      if (RUN_ENDS.includes(at!))
        return { action: { type: "startRun", player: id }, memory: FRESH };
      const [west, east] = RUN_ENDS;
      goal = distance(at!, west) <= distance(at!, east) ? west : east;
    } else if (goal === null || goal === at || path === null) {
      const { city, perDot } = bestJob(state, player);
      const stop =
        stops && left > 0 ? bestStop(state, player, stops, left, perDot) : null;
      toBuy = stop !== null;
      goal = stop ?? city;
      if (stop === at) return decide(state, { goal, path: null, toBuy });
      if (goal === at && isCity(at))
        return { action: { type: "pickUp", player: id }, memory: FRESH };
    }
  }
  path ??= shortestPath(at!, stopToday(state, goal!, stops));
  if (path.length === 0 && at === goal && left > 0) return decide(state, FRESH);
  const [to, ...rest] = path;
  if (left === 0 || to === undefined)
    return {
      action: buyHere()?.action ?? sleep(state, player),
      memory: { goal, path: null, toBuy },
    };
  return {
    action: { type: "drive", player: id, to },
    memory: to === goal && !toBuy ? FRESH : { goal, path: rest, toBuy },
  };
}
