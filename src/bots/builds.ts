import { otherEnd, type CityId, type TrackId } from "../data/railMap.ts";
import {
  allSettled,
  boardOf,
  hasRail,
  networkOf,
  ownerOf,
  scoreOf,
  type GameState,
  type PlayerId,
} from "../engine/index.ts";
import {
  cityPositions,
  routeFinder,
  trackCostShare,
  turnsLeft,
} from "./routes.ts";
import { STYLES, type BotStyle } from "./styles.ts";

/** Building toward a target needs more turns left than this. */
const ROUTE_TURNS = 2;
/** Cash kept back when building toward a target. */
const ROUTE_RESERVE = 100;
/** Cash kept back when finishing a region, until the last turns. */
const REGION_RESERVE = 200;
const REGION_RESERVE_TURNS = 2;
/** Regions that cost more to finish are ignored. */
const MAX_REGION_COST = 4000;
/** Cash a bot expects to earn per turn. */
const EXPECTED_INCOME = 350;
/** The most a bot pays for a track just to end the game. */
const MAX_ENDING_COST = 800;

/** The best score among everyone else. */
function bestRivalScore(state: GameState, player: PlayerId): number {
  const rivals = state.players.filter((p) => p.id !== player);
  return Math.max(...rivals.map((p) => scoreOf(state, p.id)));
}

/** Would this track drive the spike while the player is not strictly ahead? */
export function givesAwayTheWin(
  state: GameState,
  player: PlayerId,
  track: TrackId,
): boolean {
  return (
    state.finalRound === null &&
    state.round < state.rules.roundCap &&
    allSettled(state, track) &&
    scoreOf(state, player) <= bestRivalScore(state, player)
  );
}

/** One direction along a track the player owns or could build. */
type Link = { track: TrackId; from: number; to: number; spaces: number };

/** By the position of the city they leave. Own track counts 0 spaces. */
function openLinks(state: GameState, player: PlayerId): Link[][] {
  const board = boardOf(state);
  const positions = cityPositions(board);
  return [...board.cities.keys()].map((city, from) =>
    board.tracksAt.get(city)!.flatMap((id) => {
      const owner = ownerOf(state, id);
      if (owner !== null && owner !== player) return [];
      const track = board.tracks.get(id)!;
      const to = positions.get(otherEnd(track, city))!;
      return { track: id, from, to, spaces: owner === null ? track.spaces : 0 };
    }),
  );
}

type Completion = { spaces: number; tracks: Set<TrackId> };

/**
 * New track that links all of a region's cities, or null. Grows out from the
 * first city, always to the nearest one still missing.
 */
function cheapestCompletion(
  links: Link[][],
  cities: number[],
  maxSpaces: number,
): Completion | null {
  const size = links.length;
  const linked = new Uint8Array(size);
  linked[cities[0]!] = 1;
  const missing = new Set(cities.slice(1));
  const tracks = new Set<TrackId>();
  let spaces = 0;

  while (missing.size > 0) {
    const total = Float64Array.from(linked, (is) => (is ? 0 : Infinity));
    const arrival = Array.from({ length: size }, (): Link | null => null);
    const done = new Uint8Array(size);
    let city: number;
    for (;;) {
      city = -1;
      let least = Infinity;
      for (let i = 0; i < size; i++) {
        if (!done[i] && total[i]! < least) {
          least = total[i]!;
          city = i;
        }
      }
      if (city < 0) return null;
      if (missing.has(city)) break;
      done[city] = 1;
      for (const link of links[city]!) {
        const reached = least + (tracks.has(link.track) ? 0 : link.spaces);
        if (reached >= total[link.to]!) continue;
        total[link.to] = reached;
        arrival[link.to] = link;
      }
    }

    spaces += total[city]!;
    if (spaces > maxSpaces) return null;
    missing.delete(city);
    while (!linked[city]) {
      linked[city] = 1;
      const link = arrival[city]!;
      if (link.spaces > 0) tracks.add(link.track);
      city = link.from;
    }
  }
  return { spaces, tracks };
}

/** The track that gains the most, or null if none gains anything. */
function mostGain(options: [TrackId, number][]): TrackId | null {
  let choice: TrackId | null = null;
  let most = 0;
  for (const [track, gain] of options)
    if (gain > most) [choice, most] = [track, gain];
  return choice;
}

/** Tracks worth building once the trains are done, best idea first. */
function* ideas(
  state: GameState,
  playerId: PlayerId,
  style: BotStyle,
  targets: (CityId | null)[],
): Generator<TrackId> {
  const { rules } = state;
  const { regionValue, grantReserve } = STYLES[style];
  const board = boardOf(state);
  const positions = cityPositions(board);
  const player = state.players.find((p) => p.id === playerId)!;
  const network = networkOf(state, playerId);
  const turns = turnsLeft(state);
  const costOf = (track: TrackId) =>
    board.tracks.get(track)!.spaces * rules.trackCostPerSpace;
  const touchesNetwork = (id: TrackId) => {
    const { from, to } = board.tracks.get(id)!;
    return network.has(from) || network.has(to);
  };

  /** The first unbuilt track between a train and its target. */
  const nextOnRoute = (
    routesAt: ReturnType<typeof routeFinder>,
    train: number,
    target: CityId,
  ): TrackId | null => {
    const { position } = player.trains[train]!;
    const start = position.at === "city" ? position.city : position.to;
    const goal = positions.get(target)!;
    let city = start;
    while (city !== target) {
      const track = routesAt(positions.get(city)!).firstTrack[goal]!;
      if (track < 0) return null;
      if (ownerOf(state, track) === null) {
        const inReach =
          touchesNetwork(track) || (position.at === "city" && city === start);
        const affordable = player.cash >= costOf(track) + ROUTE_RESERVE;
        return inReach && affordable ? track : null;
      }
      city = otherEnd(board.tracks.get(track)!, city);
    }
    return null;
  };

  if (turns > ROUTE_TURNS) {
    const routesAt = routeFinder(state, playerId, style, "normal");
    for (const train of player.trains.keys()) {
      const target = targets[train] ?? null;
      const track =
        target === null ? null : nextOnRoute(routesAt, train, target);
      if (track !== null) yield track;
    }
  }

  const frontier = [...board.tracks.keys()].filter(
    (track) => ownerOf(state, track) === null && touchesNetwork(track),
  );

  const links = openLinks(state, playerId);
  const builds = player.hasCrew ? rules.buildsWithCrew : rules.buildsPerTurn;
  const reserve = turns > REGION_RESERVE_TURNS ? REGION_RESERVE : 0;
  const regionWorth = rules.pointsPerRegion * rules.cashPerPoint * regionValue;
  const finishing = mostGain(
    board.regions.flatMap((region): [TrackId, number][] => {
      const plan = cheapestCompletion(
        links,
        board.citiesByRegion.get(region)!.map((city) => positions.get(city)!),
        MAX_REGION_COST / rules.trackCostPerSpace,
      );
      if (!plan) return [];
      const cost = plan.spaces * rules.trackCostPerSpace;
      if (plan.tracks.size > turns * builds) return [];
      if (cost > player.cash + (turns - 1) * EXPECTED_INCOME) return [];
      const [first] = frontier
        .filter((track) => plan.tracks.has(track))
        .toSorted((a, b) => costOf(a) - costOf(b));
      if (first === undefined || player.cash < costOf(first) + reserve)
        return [];
      return [[first, regionWorth - cost]];
    }),
  );
  if (finishing !== null) yield finishing;

  const costShare = trackCostShare(state, style, "normal");
  const earning = mostGain(
    frontier
      .filter((track) => player.cash >= costOf(track) + grantReserve)
      .map((id) => {
        const { from, to } = board.tracks.get(id)!;
        const newCities = [from, to].filter((city) => !hasRail(state, city));
        const grants = newCities.length * rules.landGrant;
        return [id, grants - costOf(id) * costShare];
      }),
  );
  if (earning !== null) yield earning;

  if (state.finalRound !== null) return;
  const lead = scoreOf(state, playerId) - bestRivalScore(state, playerId);
  for (const track of frontier) {
    const cost = costOf(track);
    if (cost > MAX_ENDING_COST || cost > player.cash) continue;
    if (lead > cost / rules.cashPerPoint && allSettled(state, track))
      yield track;
  }
}

/** The player must have a build left. `targets` has one entry per train. */
export function extraBuild(
  state: GameState,
  player: PlayerId,
  style: BotStyle,
  targets: (CityId | null)[],
): TrackId | null {
  for (const track of ideas(state, player, style, targets))
    if (!givesAwayTheWin(state, player, track)) return track;
  return null;
}
