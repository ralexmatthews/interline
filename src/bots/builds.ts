import {
  otherEnd,
  type CityId,
  type RegionId,
  type TrackId,
} from "../data/railMap.ts";
import {
  allSettled,
  boardOf,
  buildsPerTurn,
  grantFor,
  linkedCities,
  networkOf,
  ownerOf,
  scoreOf,
  settledRegions,
  trackCost,
  type GameState,
  type PlayerId,
} from "../engine/index.ts";
import { rewardWorth } from "./regions.ts";
import {
  cityPositions,
  roundsOver,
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
/** Cash kept back when building for land grants. */
const GRANT_RESERVE = 300;
/** Regions that cost more to finish are ignored. */
const MAX_REGION_COST = 6000;
/** Cash a bot expects to earn per turn. */
const EXPECTED_INCOME = 350;
/** The most a bot pays for a track just to end the game. */
const MAX_ENDING_COST = 1200;
/** With this many turns left, a bot in the lead works toward the spike. */
const ENDING_TURNS = 7;
/** This many rounds over, it does so whatever that costs its lead. */
const ENDING_PATIENCE = 6;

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
    allSettled(state, track) &&
    scoreOf(state, player) <= bestRivalScore(state, player)
  );
}

/** One direction along a track that is built or could be. */
type Link = { track: TrackId; from: number; to: number; spaces: number };

/**
 * By the position of the city they leave. Built track counts 0 spaces. Only
 * the player's own is included, or everyone's for null.
 */
function openLinks(state: GameState, player: PlayerId | null): Link[][] {
  const board = boardOf(state);
  const positions = cityPositions(board);
  return [...board.cities.keys()].map((city, from) =>
    board.tracksAt.get(city)!.flatMap((id) => {
      const owner = ownerOf(state, id);
      if (owner !== null && player !== null && owner !== player) return [];
      const track = board.tracks.get(id)!;
      const to = positions.get(otherEnd(track, city))!;
      return { track: id, from, to, spaces: owner === null ? track.spaces : 0 };
    }),
  );
}

/**
 * Links the nearest `wanted` city to those already `linked`, and returns the
 * new track it takes, in spaces. Adds to `linked` and `tracks`, and takes the
 * city out of `wanted`. Null if none can be reached.
 */
function linkNearest(
  links: Link[][],
  linked: Uint8Array,
  tracks: Set<TrackId>,
  wanted: Set<number>,
): number | null {
  const size = links.length;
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
    if (wanted.has(city)) break;
    done[city] = 1;
    for (const link of links[city]!) {
      const reached = least + (tracks.has(link.track) ? 0 : link.spaces);
      if (reached >= total[link.to]!) continue;
      total[link.to] = reached;
      arrival[link.to] = link;
    }
  }

  const spaces = total[city]!;
  wanted.delete(city);
  while (!linked[city]) {
    linked[city] = 1;
    const link = arrival[city]!;
    if (link.spaces > 0) tracks.add(link.track);
    city = link.from;
  }
  return spaces;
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
  const linked = new Uint8Array(links.length);
  linked[cities[0]!] = 1;
  const missing = new Set(cities.slice(1));
  const tracks = new Set<TrackId>();
  let spaces = 0;
  while (missing.size > 0) {
    const more = linkNearest(links, linked, tracks, missing);
    if (more === null || spaces + more > maxSpaces) return null;
    spaces += more;
  }
  return { spaces, tracks };
}

/**
 * New track that settles every region, or null. Counts everyone's track, and
 * adds what links it to the player's own if that can be built.
 */
function cheapestEnding(state: GameState, player: PlayerId): Completion | null {
  const board = boardOf(state);
  const positions = cityPositions(board);
  const settled = settledRegions(state);
  if (settled.length === 0) return null;
  const citiesOf = (region: RegionId) =>
    board.citiesByRegion.get(region)!.map((city) => positions.get(city)!);

  const links = openLinks(state, null);
  const linked = new Uint8Array(links.length);
  linked[citiesOf(settled[0]!)[0]!] = 1;
  const tracks = new Set<TrackId>();
  let spaces = 0;
  for (const region of board.regions) {
    if (settled.includes(region)) continue;
    const [capital, ...others] = citiesOf(region);
    const wanted = new Set(others);
    for (let i = 0; i < state.rules.settledCities; i++) {
      const next = i === 0 ? new Set([capital!]) : wanted;
      const more = linkNearest(links, linked, tracks, next);
      if (more === null) return null;
      spaces += more;
    }
  }

  const own = new Uint8Array(links.length);
  for (const city of networkOf(state, player)) own[positions.get(city)!] = 1;
  const ends = [...tracks].flatMap((id) => {
    const { from, to } = board.tracks.get(id)!;
    return [positions.get(from)!, positions.get(to)!];
  });
  const more = linkNearest(
    openLinks(state, player),
    own,
    tracks,
    new Set(ends),
  );
  // Rivals may have boxed the player in. See `endingStop`.
  return { spaces: spaces + (more ?? 0), tracks };
}

/** What a bot in the lead should build to end the game, or null to play on. */
function endingFor(state: GameState, player: PlayerId): Completion | null {
  const { rules, finalRound, players } = state;
  if (finalRound !== null || turnsLeft(state) > ENDING_TURNS) return null;
  const lead = scoreOf(state, player) - bestRivalScore(state, player);
  if (lead <= 0) return null;
  const ending = cheapestEnding(state, player);
  if (!ending) return null;
  const cost = trackCost(rules, ending);
  const { cash } = players.find((p) => p.id === player)!;
  const pays = lead > cost / rules.cashPerPoint && cost <= cash;
  return pays || roundsOver(state) >= ENDING_PATIENCE ? ending : null;
}

/**
 * Where the first train must go to build the ending, when the player's own network
 * cannot reach it. Null when there is no need.
 */
export function endingStop(
  state: GameState,
  player: PlayerId,
): { city: CityId; tracks: TrackId[] } | null {
  const ending = endingFor(state, player);
  if (!ending) return null;
  const { tracks } = boardOf(state);
  const network = networkOf(state, player);
  const ends = [...ending.tracks].flatMap((id) => {
    const { from, to } = tracks.get(id)!;
    return [from, to];
  });
  if (ends.some((city) => network.has(city))) return null;
  const { position } = state.players.find((p) => p.id === player)!.trains[0]!;
  const start = position.at === "city" ? position.city : position.to;
  // The other end may be on rails that nothing links to the train's.
  const linked = linkedCities(state, start);
  const city = ends.find((end) => linked.has(end));
  if (city === undefined) return null;
  const here = [...ending.tracks].filter((id) => {
    const { from, to } = tracks.get(id)!;
    return from === city || to === city;
  });
  return { city, tracks: here };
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
  const { regionValue, specialty, mixed } = STYLES[style];
  const board = boardOf(state);
  const positions = cityPositions(board);
  const player = state.players.find((p) => p.id === playerId)!;
  const network = networkOf(state, playerId);
  const turns = turnsLeft(state);
  const costOf = (track: TrackId) => trackCost(rules, board.tracks.get(track)!);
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
  const builds = buildsPerTurn(rules, player);
  const reserve = turns > REGION_RESERVE_TURNS ? REGION_RESERVE : 0;
  const points = rules.pointsPerRegion * rules.cashPerPoint;
  const finishing = mostGain(
    board.regions.flatMap((region): [TrackId, number][] => {
      const plan = cheapestCompletion(
        links,
        board.citiesByRegion.get(region)!.map((city) => positions.get(city)!),
        MAX_REGION_COST / rules.trackCostPerSpace,
      );
      if (!plan) return [];
      const cost = trackCost(rules, plan);
      if (plan.tracks.size > turns * builds) return [];
      if (cost > player.cash + (turns - 1) * EXPECTED_INCOME) return [];
      const [first] = frontier
        .filter((track) => plan.tracks.has(track))
        .toSorted((a, b) => costOf(a) - costOf(b));
      if (first === undefined || player.cash < costOf(first) + reserve)
        return [];
      const lean = board.specialties.get(region) ? specialty : mixed;
      const reward = rewardWorth(state, playerId, region) * lean.reward;
      const worth = points + reward;
      return [[first, worth * regionValue - cost]];
    }),
  );
  if (finishing !== null) yield finishing;

  const costShare = trackCostShare(state, style, "normal");
  const earning = mostGain(
    frontier
      .filter((track) => player.cash >= costOf(track) + GRANT_RESERVE)
      .map((id) => [id, grantFor(state, id) - costOf(id) * costShare]),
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

  const ending = endingFor(state, playerId);
  if (!ending) return;
  yield* frontier.filter(
    (track) => ending.tracks.has(track) && costOf(track) <= player.cash,
  );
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
