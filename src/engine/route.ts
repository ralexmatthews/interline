import { otherEnd, type CityId, type TrackId } from "../data/railMap.ts";
import { boardOf, hasRail, networkOf, ownerOf } from "./network.ts";
import { buildsPerTurn, trackCost } from "./rules.ts";
import type { GameState, PlayerId } from "./types.ts";

export type RouteStep = {
  track: TrackId;
  from: CityId;
  to: CityId;
  owner: PlayerId | null;
};
export type TripRoute = {
  /** Whole tracks still to enter. */
  steps: RouteStep[];
  /** Includes finishing the current track. */
  spaces: number;
  /** 1 means arriving this turn. */
  turns: number;
  tolls: Record<PlayerId, number>;
  trackCost: number;
  /** Not taken off the cost: grants are paid after building. */
  grants: number;
  /** Cash missing for the tolls and track. */
  short: number;
  /** Arrives after the last round. */
  tooLate: boolean;
};
export type RouteChoices = { fastest: TripRoute; cheapest: TripRoute };

/** One way to get somewhere, linked back to where it came from. */
type Leg = {
  back: Leg | null;
  step: RouteStep | null;
  city: CityId;
  /** Stops already made. */
  stops: number;
  /** Movement used since now, with what is lost waiting for builds. */
  time: number;
  /** The turn of the last build, and how many builds that turn has used. */
  buildTurn: number;
  buildsUsed: number;
  /** Tolls and track. */
  paid: number;
  /** Track this route has already built. */
  built: ReadonlySet<TrackId>;
  /** Cities reached by `built`. */
  reach: ReadonlySet<CityId>;
};

/** True when `a` is at least as good as `b` in every way. */
function covers(a: Leg, b: Leg): boolean {
  const buildsFirst = a.buildTurn - b.buildTurn || a.buildsUsed - b.buildsUsed;
  return a.time <= b.time && a.paid <= b.paid && buildsFirst <= 0;
}

/**
 * For the current player's train, through `stops` in order. Null outside a
 * turn. Assumes nobody else moves, and that the money can be found.
 */
export function planRoutes(
  state: GameState,
  trainIndex: number,
  stops: CityId[],
): RouteChoices | null {
  const player = state.players[state.current]!;
  const train = player.trains[trainIndex];
  if (state.phase.kind !== "turn" || !train) return null;
  const { rules, phase } = state;
  const { position, movesLeft, speed } = train;
  const board = boardOf(state);
  const perTurn = buildsPerTurn(rules, player);
  const network = networkOf(state, player.id);
  for (const other of player.trains)
    if (other !== train && other.position.at === "city")
      network.add(other.position.city);

  const turnAt = (time: number): number =>
    time <= movesLeft ? 1 : 1 + Math.ceil((time - movesLeft) / speed);
  const startOf = (turn: number): number =>
    turn <= 1 ? 0 : movesLeft + (turn - 2) * speed;
  const nextStop = (city: CityId, made: number): number => {
    let count = made;
    while (count < stops.length && stops[count] === city) count++;
    return count;
  };

  const ride = (leg: Leg, track: TrackId): Leg | null => {
    const info = board.tracks.get(track)!;
    const to = otherEnd(info, leg.city);
    const owner = ownerOf(state, track);
    const next: Leg = {
      ...leg,
      back: leg,
      step: { track, from: leg.city, to, owner },
      city: to,
      stops: nextStop(to, leg.stops),
    };
    if (owner === null && !leg.built.has(track)) {
      const ends = [leg.city, to];
      const buildNow =
        position.at === "city" &&
        ends.includes(start) &&
        leg.buildTurn === 1 &&
        leg.buildsUsed < phase.buildsLeft;
      const buildAhead =
        buildNow ||
        ends.some((city) => network.has(city) || leg.reach.has(city));
      const earliest = buildAhead ? 1 : turnAt(leg.time);
      if (earliest > leg.buildTurn) {
        next.buildTurn = earliest;
        next.buildsUsed = 0;
      }
      if (next.buildTurn === 1 && next.buildsUsed >= phase.buildsLeft) {
        next.buildTurn = 2;
        next.buildsUsed = 0;
      }
      if (next.buildTurn > 1) {
        if (perTurn <= 0) return null;
        if (next.buildsUsed >= perTurn) {
          next.buildTurn++;
          next.buildsUsed = 0;
        }
      }
      next.buildsUsed++;
      next.time = Math.max(leg.time, startOf(next.buildTurn));
      next.paid += trackCost(rules, info);
      next.built = new Set(leg.built).add(track);
      next.reach = new Set(leg.reach).add(leg.city).add(to);
    } else if (owner !== null && owner !== player.id) {
      next.paid += rules.toll;
    }
    next.time += info.spaces;
    return next;
  };

  const start = position.at === "city" ? position.city : position.to;
  const first: Leg = {
    back: null,
    step: null,
    city: start,
    stops: nextStop(start, 0),
    time: position.at === "city" ? 0 : position.left,
    buildTurn: 1,
    buildsUsed: 0,
    paid: 0,
    built: new Set(),
    reach: new Set(),
  };

  // Legs wait under their arrival time, so they are settled in time order.
  const waiting: Leg[][] = [];
  const wait = (leg: Leg) => (waiting[leg.time] ??= []).push(leg);
  const settled = new Map<string, Leg[]>();
  const arrivals: Leg[] = [];
  wait(first);
  for (let time = 0; time < waiting.length; time++) {
    const legs = (waiting[time] ?? []).toSorted((a, b) => a.paid - b.paid);
    for (const leg of legs) {
      const key = `${leg.stops} ${leg.city}`;
      const rivals = settled.get(key) ?? [];
      if (rivals.some((rival) => covers(rival, leg))) continue;
      settled.set(key, [...rivals, leg]);
      if (leg.stops === stops.length) {
        arrivals.push(leg);
        continue;
      }
      for (const track of board.tracksAt.get(leg.city)!) {
        const next = ride(leg, track);
        if (next) wait(next);
      }
    }
  }
  if (arrivals.length === 0) return null;

  const describe = (end: Leg): TripRoute => {
    const steps: RouteStep[] = [];
    for (let leg: Leg | null = end; leg?.step; leg = leg.back)
      steps.unshift(leg.step);
    const tolls: Record<PlayerId, number> = {};
    let spaces = first.time;
    for (const { track, owner } of steps) {
      spaces += board.tracks.get(track)!.spaces;
      if (owner !== null && owner !== player.id)
        tolls[owner] = (tolls[owner] ?? 0) + rules.toll;
    }
    let cost = 0;
    const newCities = new Set<CityId>();
    for (const track of end.built) {
      const info = board.tracks.get(track)!;
      cost += trackCost(rules, info);
      for (const city of [info.from, info.to])
        if (!hasRail(state, city)) newCities.add(city);
    }
    const turns = turnAt(end.time);
    return {
      steps,
      spaces,
      turns,
      tolls,
      trackCost: cost,
      grants: newCities.size * rules.landGrant,
      short: Math.max(0, end.paid - player.cash),
      tooLate: state.round + turns - 1 > (state.finalRound ?? Infinity),
    };
  };
  // Arrivals are in time order, and by cost within the same time.
  const cheapest = arrivals.reduce((a, b) => (b.paid < a.paid ? b : a));
  return { fastest: describe(arrivals[0]!), cheapest: describe(cheapest) };
}
