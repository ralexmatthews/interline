import { distance, type CityId, type TrackId } from "../data/railMap.ts";
import {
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
  ticketShare: 0.15,
  maxTicket: 1500,
  rivalInRegion: -150,
  luck: 150,
};
/** How much each thing adds to a starter track's score. */
const STARTER = {
  costShare: -0.5,
  homeRegion: 120,
  perTrackBeyond: 12,
  ticketShare: 0.5,
  towardTicketShare: 0.06,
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

  const score = ({ id, region, isCapital }: (typeof free)[number]): number => {
    const tracks = board.tracksAt.get(id)!;
    const spaces = tracks.reduce((n, t) => n + board.tracks.get(t)!.spaces, 0);
    const pay = state.offers[region]!.filter(
      (ticket) =>
        ticket.from === id &&
        (style !== "localLooper" || ticket.spaces < state.rules.longTicketFrom),
    ).map(({ payout }) => Math.min(payout, HOME.maxTicket));
    const rivals = taken.filter(
      (home) => board.cities.get(home)!.region === region,
    );
    return (
      tracks.length * HOME.perTrack +
      spaces * HOME.perSpace +
      (isCapital ? HOME.capital : 0) +
      Math.max(0, ...pay) * HOME.ticketShare +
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
  const { rules } = state;
  const board = boardOf(state);
  const player = state.players[state.current]!;
  const homeRegion = board.cities.get(player.home!)!.region;
  const network = networkOf(state, player.id);
  const tickets = Object.values(state.offers).flat();

  const affordable = [...board.tracks.values()].filter(
    ({ id, spaces }) =>
      ownerOf(state, id) === null &&
      spaces * rules.trackCostPerSpace <= player.cash,
  );
  const touching = (ends: number) =>
    affordable.filter(
      ({ from, to }) =>
        Number(network.has(from)) + Number(network.has(to)) === ends,
    );
  const outward = touching(1);
  const options = outward.length > 0 ? outward : touching(2);

  const score = (track: (typeof options)[number]): number => {
    const city = network.has(track.from) ? track.to : track.from;
    let total =
      track.spaces * rules.trackCostPerSpace * STARTER.costShare +
      board.tracksAt.get(city)!.length * STARTER.perTrackBeyond +
      (board.cities.get(city)!.region === homeRegion ? STARTER.homeRegion : 0);
    for (const { from, to, spaces, payout } of tickets) {
      const links =
        (from === city && network.has(to)) ||
        (to === city && network.has(from));
      if (links) total += payout * STARTER.ticketShare;
      else if (
        network.has(from) &&
        spaces >= rules.longTicketFrom &&
        distance(board, city, to) < spaces
      )
        total += payout * STARTER.towardTicketShare;
    }
    return total;
  };

  const [track, next] = pickBest(options, score, STARTER.luck, rng);
  return [track.id, next];
}
