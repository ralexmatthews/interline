import {
  distancesFrom,
  nextTo,
  numberOf,
  SPOT_IDS,
  spotAt,
  type SpotId,
} from "../data/highwayMap.ts";
import { rangeWith, type GameState } from "../engine/index.ts";

/** About what a bot earns for each dot of a day, used or not. */
const DOT_VALUE = 700;
/** Money for a rival also helps them win. */
const RIVAL_WEIGHT = 1.3;

/** Every spot within some dots of each spot, nearest first. */
const reaches = new Map<number, { spots: number[]; dots: number[] }>();
let reachesUpTo = 0;

function within(from: number, range: number) {
  if (range > reachesUpTo) {
    reaches.clear();
    reachesUpTo = range;
  }
  const known = reaches.get(from);
  if (known) return known;
  const seen = new Map([[from, 0]]);
  for (const [spot, dots] of seen)
    if (dots < reachesUpTo)
      for (const next of nextTo(spot))
        if (!seen.has(next)) seen.set(next, dots + 1);
  const reach = { spots: [...seen.keys()], dots: [...seen.values()] };
  reaches.set(from, reach);
  return reach;
}

/** The spots after `from` on a shortest way to `to`. */
export function shortestPath(from: SpotId, to: SpotId): SpotId[] {
  const dots = distancesFrom(to);
  const path: SpotId[] = [];
  let at = numberOf(from);
  while (dots[at]! > 0) {
    at = nextTo(at).find((next) => dots[next] === dots[at]! - 1)!;
    path.push(SPOT_IDS[at]!);
  }
  return path;
}

/** What sleeping at each spot costs a player, in dollars. */
function nightCosts(state: GameState, player: string): Float64Array {
  const { nightPrice } = state.rules;
  return Float64Array.from(SPOT_IDS, (id) => {
    const owners = spotAt(id).highways.map((h) => state.owners[h]);
    if (owners.includes(player)) return 0;
    return owners.includes(undefined) ? nightPrice : nightPrice * RIVAL_WEIGHT;
  });
}

/**
 * Where the current player should drive to today, on the way to `goal`: the
 * goal itself, or the best place to sleep. Weighs time against paid nights, and
 * against what can be bought by stopping: `worth`, by the spot's number.
 */
export function stopToday(
  state: GameState,
  goal: SpotId,
  worth: ReadonlyMap<number, number> = new Map(),
): SpotId {
  const player = state.players[state.current]!;
  if (state.phase.kind !== "turn") return player.at!;
  const { left } = state.phase;
  const range = rangeWith(state.rules, player.upgrades);
  const start = numberOf(player.at!);
  const end = numberOf(goal);
  const toGoal = distancesFrom(goal);
  if (toGoal[start]! <= left) return goal;
  const nights = nightCosts(state, player.id);

  // The best way to wake up at each spot. A* over nights, not dots.
  const best = new Float64Array(SPOT_IDS.length).fill(Infinity);
  const first = new Int32Array(SPOT_IDS.length).fill(-1);
  const done = new Uint8Array(SPOT_IDS.length);
  const open: number[] = [];
  const reach = (from: number, dots: number, cost: number, via: number) => {
    const { spots, dots: away } = within(from, range);
    for (let i = 0; i < spots.length && away[i]! <= dots; i++) {
      const spot = spots[i]!;
      // Only tonight's purchase counts. Rivals can be faster to a later one.
      const gain = via === -1 ? (worth.get(spot) ?? 0) : 0;
      const total =
        cost + dots * DOT_VALUE + (gain > 0 ? -gain : nights[spot]!);
      if (done[spot] || total >= best[spot]!) continue;
      if (best[spot] === Infinity) open.push(spot);
      best[spot] = total;
      first[spot] = via === -1 ? spot : via;
    }
  };
  reach(start, left, 0, -1);
  let finish = Infinity;
  let answer = start;
  while (open.length > 0) {
    let pick = 0;
    let least = Infinity;
    for (let i = 0; i < open.length; i++) {
      const spot = open[i]!;
      const guess = best[spot]! + toGoal[spot]! * DOT_VALUE;
      if (guess < least) [pick, least] = [i, guess];
    }
    if (least >= finish) break;
    const spot = open[pick]!;
    open[pick] = open.at(-1)!;
    open.pop();
    done[spot] = 1;
    if (toGoal[spot]! <= range) {
      finish = best[spot]! + toGoal[spot]! * DOT_VALUE;
      answer = spot === end ? end : first[spot]!;
    } else reach(spot, range, best[spot]!, first[spot]!);
  }
  return SPOT_IDS[answer]!;
}
