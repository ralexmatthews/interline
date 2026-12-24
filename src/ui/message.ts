import type { LogEntry } from "../app/save.ts";
import { isBotTurn } from "../app/store.ts";
import type { Selection, Trip } from "../app/trip.ts";
import type { CityId } from "../data/railMap.ts";
import {
  allSettled,
  boardOf,
  grantFor,
  payFor,
  trackCost,
  tracksOf,
  type GameState,
  type RouteChoices,
  type TripRoute,
} from "../engine/index.ts";
import { describeChange, money, plural, trackName } from "./describe.ts";

function aboutCity(game: GameState, city: CityId): string {
  const { makes } = boardOf(game).cities.get(city)!;
  const order = game.orders[city]!;
  const pay = payFor(game, game.players[game.current]!.id, order);
  const wanted = `${plural(order.loads, "load")} of ${order.cargo}`;
  const { orderGrowth } = game.rules;
  const rise = orderGrowth > 0 ? `, up ${money(orderGrowth)} a round` : "";
  return `${city} makes ${makes} and wants ${wanted} for ${money(pay)}${rise}.`;
}

function aboutHome(game: GameState, city: CityId): string {
  const { isCapital, region, makes } = boardOf(game).cities.get(city)!;
  const where = isCapital ? `the capital of ${region}` : `in ${region}`;
  return `${city} is ${where} and makes ${makes}.`;
}

function aboutTrack(game: GameState, track: number): string {
  const info = boardOf(game).tracks.get(track)!;
  const cost = money(trackCost(game.rules, info));
  const grant = grantFor(game, track);
  const bonus = grant > 0 ? `, then a ${money(grant)} land grant` : "";
  const spike =
    game.spikeBy === null && allSettled(game, track)
      ? " Building it drives the Golden Spike."
      : "";
  return `${trackName(game, track)}: ${plural(info.spaces, "space")} for ${cost}${bonus}.${spike}`;
}

function aboutRoute(route: TripRoute): string {
  const tolls = Object.values(route.tolls).reduce((sum, t) => sum + t, 0);
  const facts = [
    plural(route.spaces, "space"),
    plural(route.turns, "turn"),
    ...(tolls > 0 ? [`${money(tolls)} tolls`] : []),
    ...(route.trackCost > 0 ? [`${money(route.trackCost)} of track`] : []),
  ].join(", ");
  const short = route.short > 0 ? ` You are ${money(route.short)} short.` : "";
  const late = route.tooLate ? " That is after the last round." : "";
  return `${facts}.${short}${late}`;
}

function aboutTrip(
  game: GameState,
  { train, stops, choices }: Trip,
  choice: keyof RouteChoices,
): string {
  const { position } = game.players[game.current]!.trains[train]!;
  const here = position.at === "city" ? position.city : null;
  if (here === stops.at(-1)) return aboutCity(game, here);
  const city = stops.at(-1)!;
  return `To ${city}: ${aboutRoute(choices[choice])} ${aboutCity(game, city)}`;
}

/** The one line shown under the board. */
export function messageFor(
  game: GameState,
  view: {
    selection: Selection | null;
    trip: Trip | null;
    routeChoice: keyof RouteChoices;
    log: readonly LogEntry[];
  },
): string | null {
  const { selection, trip, routeChoice, log } = view;
  const player = game.players[game.current]!;
  if (game.phase.kind === "gameOver") return null;
  if (isBotTurn(game)) {
    const last = log.at(-1)?.change;
    return last && last.kind !== "turn"
      ? `${describeChange(last, game).replace(/\.$/, "")}.`
      : `${player.name} is playing.`;
  }
  switch (game.phase.kind) {
    case "chooseHome":
      return selection?.kind === "city"
        ? aboutHome(game, selection.city)
        : `${player.name}: tap a capital to make it your home.`;
    case "starterTrack": {
      const left = game.rules.starterTracks - tracksOf(game, player.id).length;
      const { region } = boardOf(game).cities.get(player.home!)!;
      return `${player.name}: place ${left} more free ${left === 1 ? "track" : "tracks"} in ${region}. Tap the ties.`;
    }
    case "turn": {
      if (selection?.kind === "track") return aboutTrack(game, selection.track);
      if (trip) return aboutTrip(game, trip, routeChoice);
      const fresh =
        !game.phase.upgraded &&
        player.trains.every((t) => t.movesLeft === t.speed);
      if (!fresh) return null;
      const hint =
        game.round === 1 ? " Tap an arrow to ride, or bare ties to build." : "";
      return `${player.name}'s turn.${hint}`;
    }
  }
}
