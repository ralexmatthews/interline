import {
  otherEnd,
  type Board,
  type CityId,
  type TrackId,
} from "../data/railMap.ts";
import {
  boardOf,
  buildsPerTurn,
  hasRail,
  ownerOf,
  trackCost,
  type GameState,
  type PlayerId,
} from "../engine/index.ts";
import { STYLES, type BotStyle } from "./styles.ts";

/** Rounds a game usually lasts, by player count. */
const EXPECTED_ROUNDS: Record<number, number> = {
  2: 13,
  3: 16,
  4: 18,
  5: 19,
  6: 20,
};
/** Fewest turns to expect while the spike is not driven. */
const MIN_TURNS_LEFT = 3;
/** Own track keeps its full `trackValue` until this many turns remain. */
const TRACK_VALUE_TURNS = 9;
/** What one space of movement is worth. */
const CASH_PER_SPACE = 110;
/** Keeps routes from wandering when land grants outweigh the cost. */
const MIN_TRACK_WEIGHT = 20;
/** Cash a bot expects to earn before it reaches a track it must build. */
const EXPECTED_CASH = 300;
/** Share of a turn's movement lost waiting for a build. */
const BUILD_WAIT = 0.35;
/** How much a desperate bot still minds spending on track. */
const DESPERATE_COST = 0.25;

/** `desperate` may build, and hardly minds the cost. */
export type RouteMode = "normal" | "noBuild" | "desperate";
export type Route = {
  /** In spaces, with waiting for builds. */
  time: number;
  /** What the route costs in the bot's eyes. Negative is a gain. */
  value: number;
  /** Spent on track and tolls. */
  cash: number;
  firstTrack: TrackId | null;
};

/** How far a game with no spike yet has run past its usual length. */
export function roundsOver({ round, players }: GameState): number {
  return Math.max(0, round - EXPECTED_ROUNDS[players.length]!);
}

/** Turns the current player expects to have, counting this one. */
export function turnsLeft(state: GameState): number {
  const { round, finalRound, players } = state;
  if (finalRound !== null) return finalRound - round + 1;
  const expected = EXPECTED_ROUNDS[players.length]! - round + 1;
  return Math.max(expected, MIN_TURNS_LEFT);
}

/** Share of a track's cost the bot counts as lost. */
export function trackCostShare(
  state: GameState,
  style: BotStyle,
  mode: RouteMode,
): number {
  const fading = Math.min(1, (turnsLeft(state) - 1) / TRACK_VALUE_TURNS);
  const share = 1 - STYLES[style].trackValue * fading;
  return mode === "desperate" ? share * DESPERATE_COST : share;
}

/** Routes from one city. Arrays go by city position. */
export type RouteTable = {
  /** Infinity when unreachable. */
  time: Float64Array;
  value: Float64Array;
  cash: Float64Array;
  /** -1 for none. */
  firstTrack: Int16Array;
};

/** One direction along a track. */
type Leg = {
  track: TrackId;
  to: number;
  time: number;
  value: number;
  cash: number;
  weight: number;
};

/** Where each city sits in a `RouteTable`. */
export function cityPositions(board: Board): Map<CityId, number> {
  return new Map([...board.cities.keys()].map((city, i) => [city, i]));
}

/** The legs a player could use, by the position of the city they leave. */
function usableLegs(
  state: GameState,
  playerId: PlayerId,
  style: BotStyle,
  mode: RouteMode,
): Leg[][] {
  const { rules } = state;
  const board = boardOf(state);
  const positions = cityPositions(board);
  const player = state.players.find((p) => p.id === playerId)!;
  const costShare = trackCostShare(state, style, mode);
  const builds = buildsPerTurn(rules, player);
  // The first train's speed, whichever train is asking, as in the simulator.
  const wait = (player.trains[0]!.speed * BUILD_WAIT) / builds;

  return [...board.cities.keys()].map((from) => {
    const legs: Leg[] = [];
    for (const track of board.tracksAt.get(from)!) {
      const info = board.tracks.get(track)!;
      const { spaces } = info;
      const to = otherEnd(info, from);
      const owner = ownerOf(state, track);
      let time = spaces;
      let value = 0;
      let cash = 0;
      if (owner === null) {
        cash = trackCost(rules, info);
        if (mode === "noBuild" || cash > player.cash + EXPECTED_CASH) continue;
        value = cash * costShare - (hasRail(state, to) ? 0 : rules.landGrant);
        time += wait;
      } else if (owner !== playerId) {
        value = cash = rules.toll;
      }
      const weight = Math.max(MIN_TRACK_WEIGHT, time * CASH_PER_SPACE + value);
      legs.push({ track, to: positions.get(to)!, time, value, cash, weight });
    }
    return legs;
  });
}

/** Dijkstra. */
function cheapestRoutes(legsFrom: Leg[][], start: number): RouteTable {
  const size = legsFrom.length;
  const time = new Float64Array(size).fill(Infinity);
  const value = new Float64Array(size);
  const cash = new Float64Array(size);
  const firstTrack = new Int16Array(size).fill(-1);
  const total = new Float64Array(size).fill(Infinity);
  const done = new Uint8Array(size);
  time[start] = total[start] = 0;

  for (;;) {
    let city = -1;
    let least = Infinity;
    for (let i = 0; i < size; i++) {
      if (!done[i] && total[i]! < least) {
        least = total[i]!;
        city = i;
      }
    }
    if (city < 0) return { time, value, cash, firstTrack };
    done[city] = 1;
    for (const leg of legsFrom[city]!) {
      const { to } = leg;
      if (done[to] || least + leg.weight >= total[to]!) continue;
      total[to] = least + leg.weight;
      time[to] = time[city]! + leg.time;
      value[to] = value[city]! + leg.value;
      cash[to] = cash[city]! + leg.cash;
      firstTrack[to] = city === start ? leg.track : firstTrack[city]!;
    }
  }
}

/** Looks up routes by city position, working out each start once. */
export function routeFinder(
  state: GameState,
  player: PlayerId,
  style: BotStyle,
  mode: RouteMode,
): (from: number) => RouteTable {
  const legs = usableLegs(state, player, style, mode);
  const tables: RouteTable[] = [];
  return (from) => (tables[from] ??= cheapestRoutes(legs, from));
}

/** The city at `to` must be reachable. */
export function routeTo(table: RouteTable, to: number): Route {
  const first = table.firstTrack[to]!;
  return {
    time: table.time[to]!,
    value: table.value[to]!,
    cash: table.cash[to]!,
    firstTrack: first < 0 ? null : first,
  };
}

/** Includes `from` itself. Unreachable cities are absent. */
export function routesFrom(
  state: GameState,
  player: PlayerId,
  from: CityId,
  style: BotStyle,
  mode: RouteMode,
): Map<CityId, Route> {
  const positions = cityPositions(boardOf(state));
  const table = routeFinder(state, player, style, mode)(positions.get(from)!);
  const routes = new Map<CityId, Route>();
  for (const [city, i] of positions)
    if (table.time[i] !== Infinity) routes.set(city, routeTo(table, i));
  return routes;
}
