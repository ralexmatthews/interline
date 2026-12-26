import {
  CITIES,
  distance,
  distancesFrom,
  HIGHWAYS,
  highwayAt,
  isCity,
  numberOf,
  type CityId,
  type HighwayId,
  type SpotId,
} from "../data/highwayMap.ts";
import {
  allSold,
  highwayPrice,
  highwaysOf,
  nightsAt,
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
  /** The city it is driving to for a job, or for a cannonball run. */
  goal: CityId | null;
  /** Today's drive. Null until it is planned. */
  path: SpotId[] | null;
};

export const newMemories = (seats: number): BotMemory[] =>
  Array.from({ length: seats }, () => ({ goal: null, path: null }));

/** Dots of a job's time that go to stopping, so short jobs do not win. */
const STOP_DOTS = 1.5;
/** Cash kept back for nights. */
const RESERVE = 5000;
/** Worth of being able to buy after a delivery, early on and near the end. */
const BUY_VALUE = { early: 7000, late: 25_000 };
/** Share of highways sold when the end is near. */
const LATE = 0.8;

const styleOf = ({ bot }: Player) =>
  STYLES[bot as BotStyle] ?? STYLES.allrounder;
const soldShare = (state: GameState): number =>
  1 - unsold(state).length / HIGHWAYS.size;

/** The city whose job earns the most for each dot, with the drive there. */
function bestJobCity(state: GameState, player: Player): CityId {
  const away = distancesFrom(player.at!);
  const cheapest = Math.min(
    Infinity,
    ...unsold(state).map((id) => highwayPrice(state.rules, id)),
  );
  const late = soldShare(state) >= LATE;
  let best: CityId = CITIES[0]!;
  let most = -Infinity;
  for (const city of CITIES) {
    const { to, pay } = state.jobs[city]!;
    const canBuy = player.cash + pay >= cheapest;
    const extra = canBuy ? (late ? BUY_VALUE.late : BUY_VALUE.early) : 0;
    const dots = away[numberOf(city)]! + distance(city, to) + STOP_DOTS;
    const worth = (pay + extra) / dots;
    if (worth > most) [best, most] = [city, worth];
  }
  return best;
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

function highwayToBuy(state: GameState, player: Player): HighwayId | null {
  const { rules } = state;
  const open = unsold(state).filter(
    (id) => highwayPrice(rules, id) + RESERVE <= player.cash,
  );
  const gains = open.filter(
    (id) => highwayPrice(rules, id) < rules.scorePerHighway,
  );
  const owned = highwaysOf(state, player.id).length;
  const cheap = styleOf(player).picks(owned) === "cheap" && gains.length > 0;
  const from = cheap ? gains : open;
  const worth = cheap ? (id: HighwayId) => highwayAt(id).dots : trafficOn;
  return from.reduce<HighwayId | null>(
    (best, id) => (best === null || worth(id) > worth(best) ? id : best),
    null,
  );
}

function purchase(state: GameState, player: Player): Action | null {
  const upgrade = upgradeDue(state, player);
  if (upgrade) {
    const price = upgradePrice(state.rules, upgrade);
    if (player.cash < price + RESERVE) return null;
    return { type: "buyUpgrade", player: player.id, upgrade };
  }
  const highway = highwayToBuy(state, player);
  if (highway === null) return null;
  return { type: "buyHighway", player: player.id, highway };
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

/** One action for the current player. The same input gives the same answer. */
export function decide(
  state: GameState,
  memory: BotMemory,
): { action: Action; memory: BotMemory } {
  const player = state.players[state.current]!;
  const { id, at, job, runTo } = player;
  const fresh: BotMemory = { goal: null, path: null };
  if (state.phase.kind === "chooseStart") {
    const worth = (city: CityId) => {
      const { to, pay } = state.jobs[city]!;
      return pay / (distance(city, to) + STOP_DOTS);
    };
    // Rivals are somewhere else, so they do not race for the same jobs.
    const taken = new Set(state.players.map((p) => p.at));
    const city = CITIES.filter((c) => !taken.has(c)).reduce((a, b) =>
      worth(b) > worth(a) ? b : a,
    );
    return { action: { type: "chooseStart", player: id, city }, memory: fresh };
  }
  if (state.phase.kind !== "turn") throw new Error("The game is over.");
  const { left, buys } = state.phase;

  const bought = buys > 0 ? purchase(state, player) : null;
  if (bought) return { action: bought, memory };

  let goal = job?.to ?? runTo ?? memory.goal;
  let { path } = memory;
  if (!job && !runTo) {
    if (shouldRun(state, player)) {
      if (RUN_ENDS.includes(at!))
        return { action: { type: "startRun", player: id }, memory: fresh };
      const [west, east] = RUN_ENDS;
      goal = distance(at!, west) <= distance(at!, east) ? west : east;
    } else if (goal === null || goal === at || path === null) {
      goal = bestJobCity(state, player);
      if (goal === at && isCity(at))
        return { action: { type: "pickUp", player: id }, memory: fresh };
    }
  }
  path ??= shortestPath(at!, stopToday(state, goal!));
  if (path.length === 0 && at === goal && left > 0)
    return decide(state, { goal: null, path: null });
  const [to, ...rest] = path;
  if (left === 0 || to === undefined)
    return { action: sleep(state, player), memory: { goal, path: null } };
  const arrives = to === goal;
  return {
    action: { type: "drive", player: id, to },
    memory: arrives ? fresh : { goal, path: rest },
  };
}
