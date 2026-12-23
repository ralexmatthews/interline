import {
  distance,
  type Cargo,
  type CityId,
  type RegionId,
  type TrackId,
} from "../data/railMap.ts";
import {
  basePay,
  boardOf,
  networkOf,
  nextFloat,
  ownerOf,
  type GameState,
  type RngState,
} from "../engine/index.ts";
import type { BotStyle } from "./styles.ts";

/** How much each thing adds to a home city's score. */
const HOME = {
  perTrack: 40,
  perSpace: -8,
  capital: 60,
  orderShare: 0.15,
  /** Farthest an order counts, in spaces. */
  orderReach: 8,
  specialist: 400,
  homebody: 120,
  rivalInRegion: -150,
  luck: 150,
};
/** How much each thing adds to a starter track's score. */
const STARTER = {
  perSpace: 50,
  homeRegion: 120,
  perTrackBeyond: 12,
  orderShare: 0.25,
  luck: 80,
};

/** The option with the highest score plus up to `luck`. */
function pickBest<T>(
  options: T[],
  scoreOf: (option: T) => number,
  luck: number,
  start: RngState,
): [T, RngState] {
  let rng = start;
  let best: T | undefined;
  let most = -Infinity;
  for (const option of options) {
    const [roll, next] = nextFloat(rng);
    rng = next;
    const score = scoreOf(option) + roll * luck;
    if (score > most) [best, most] = [option, score];
  }
  if (best === undefined) throw new Error("There is nothing to pick from");
  return [best, rng];
}

/** For the current player. */
export function pickHome(
  state: GameState,
  style: BotStyle,
  rng: RngState,
): [CityId, RngState] {
  const board = boardOf(state);
  const taken = state.players.flatMap(({ home }) => home ?? []);
  const free = [...board.cities.values()].filter(
    ({ id }) => !taken.includes(id),
  );

  /** The best order in reach for this cargo. */
  const bestPay = (city: CityId, makes: Cargo): number => {
    let best = 0;
    for (const other of board.cities.keys()) {
      const { cargo, loads } = state.orders[other]!;
      if (cargo === makes && distance(board, city, other) <= HOME.orderReach)
        best = Math.max(best, basePay(state.rules, loads));
    }
    return best;
  };
  const leaning = (region: RegionId): number => {
    const specialty = board.specialties.get(region)!;
    if (style === "specialist" && specialty !== null) return HOME.specialist;
    if (style === "homebody" && specialty === null) return HOME.homebody;
    return 0;
  };

  const score = (option: (typeof free)[number]): number => {
    const { id, region, isCapital, makes } = option;
    const tracks = board.tracksAt.get(id)!;
    const spaces = tracks.reduce((n, t) => n + board.tracks.get(t)!.spaces, 0);
    const rivals = taken.filter(
      (home) => board.cities.get(home)!.region === region,
    );
    return (
      tracks.length * HOME.perTrack +
      spaces * HOME.perSpace +
      (isCapital ? HOME.capital : 0) +
      bestPay(id, makes) * HOME.orderShare +
      leaning(region) +
      rivals.length * HOME.rivalInRegion
    );
  };

  const [home, next] = pickBest(free, score, HOME.luck, rng);
  return [home.id, next];
}

/** For the current player, who must have a legal pick. */
export function pickStarter(
  state: GameState,
  rng: RngState,
): [TrackId, RngState] {
  const board = boardOf(state);
  const player = state.players[state.current]!;
  const homeRegion = board.cities.get(player.home!)!.region;
  const network = networkOf(state, player.id);

  const free = [...board.tracks.values()].filter(
    (track) => ownerOf(state, track.id) === null,
  );
  const touching = (ends: number) =>
    free.filter(
      ({ from, to }) =>
        Number(network.has(from)) + Number(network.has(to)) === ends,
    );
  const outward = touching(1);
  const options = outward.length > 0 ? outward : touching(2);

  const score = (track: (typeof options)[number]): number => {
    const city = network.has(track.from) ? track.to : track.from;
    let total =
      track.spaces * STARTER.perSpace +
      board.tracksAt.get(city)!.length * STARTER.perTrackBeyond +
      (board.cities.get(city)!.region === homeRegion ? STARTER.homeRegion : 0);
    const { makes } = board.cities.get(city)!;
    const wanted = state.orders[city]!;
    let pay = 0;
    let fillable = false;
    for (const other of network) {
      if (board.cities.get(other)!.makes === wanted.cargo) fillable = true;
      const { cargo, loads } = state.orders[other]!;
      if (cargo === makes) pay += basePay(state.rules, loads);
    }
    if (fillable) pay += basePay(state.rules, wanted.loads);
    total += pay * STARTER.orderShare;
    return total;
  };

  const [track, next] = pickBest(options, score, STARTER.luck, rng);
  return [track.id, next];
}
