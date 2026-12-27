import {
  CITIES,
  distance,
  distancesFrom,
  HIGHWAYS,
  highwayAt,
  numberOf,
  spotAt,
  type CityId,
  type HighwayId,
  type Point,
  type SpotId,
} from "../data/highwayMap.ts";
import {
  highwayPrice,
  ownerOf,
  type GameEvent,
  type GameState,
  type Job,
  type PlayerId,
} from "../engine/index.ts";
import { money, nameOf } from "../ui/describe.ts";

/** The seat of the person looking: playing now, or the last who did. */
export function viewerOf({ players, current }: GameState): number {
  for (let back = 0; back < players.length; back++) {
    const seat = (current - back + players.length) % players.length;
    if (players[seat]!.bot === null) return seat;
  }
  return current;
}

export type OpenJob = {
  city: CityId;
  job: Job;
  /** From the viewer's truck to the city, by the shortest way. */
  away: number;
  /** From the city to where the job goes. */
  dots: number;
};
export type JobOrder = "near" | "pay";

/** Every city's job, once they are dealt. */
export function openJobs(
  game: GameState,
  order: JobOrder,
  seat = viewerOf(game),
): OpenJob[] {
  const { at } = game.players[seat]!;
  const away = at === null ? null : distancesFrom(at);
  return CITIES.flatMap((city) => {
    const job = game.jobs[city];
    if (!job) return [];
    return {
      city,
      job,
      away: away?.[numberOf(city)] ?? 0,
      dots: distance(city, job.to),
    };
  }).sort(
    (a, b) =>
      (order === "near" ? a.away - b.away : b.job.pay - a.job.pay) ||
      a.away - b.away ||
      a.city.localeCompare(b.city),
  );
}

export type ForSale = {
  highway: HighwayId;
  price: number;
  /** From the viewer's truck to the nearest place on it. */
  away: number;
};
export type SaleOrder = "near" | "price" | "length";

/** Unsold highways. */
export function forSale(
  game: GameState,
  order: SaleOrder,
  seat = viewerOf(game),
): ForSale[] {
  const { at } = game.players[seat]!;
  const dots = at === null ? null : distancesFrom(at);
  const awayTo = (highway: HighwayId) =>
    dots === null
      ? 0
      : Math.min(
          ...highwayAt(highway)
            .pieces.flat()
            .map((spot) => dots[numberOf(spot)]!),
        );
  return [...HIGHWAYS.keys()]
    .filter((highway) => ownerOf(game, highway) === null)
    .map((highway) => ({
      highway,
      price: highwayPrice(game.rules, highway),
      away: awayTo(highway),
    }))
    .sort((a, b) => {
      const longer = highwayAt(b.highway).dots - highwayAt(a.highway).dots;
      const dearer = b.price - a.price;
      if (order === "near") return a.away - b.away || dearer || longer;
      return order === "price" ? dearer || longer : longer || dearer;
    });
}

/** The spot halfway along a highway's longest piece. */
export function middleOf(highway: HighwayId): SpotId {
  const [piece] = highwayAt(highway).pieces.toSorted(
    (a, b) => b.length - a.length,
  );
  return piece![Math.floor(piece!.length / 2)]!;
}

/** Money or news shown rising from the board. */
export type Float = { at: Point; text: string; player: PlayerId };

/** `game` is the state after the events. */
export function floatsFor(game: GameState, events: GameEvent[]): Float[] {
  const whereIs = (player: PlayerId): Point =>
    spotAt(game.players.find(({ id }) => id === player)!.at!);
  return events.flatMap((event): Float[] => {
    switch (event.kind) {
      case "delivered":
        return [
          {
            at: whereIs(event.player),
            text: `+${money(event.job.pay)}`,
            player: event.player,
          },
        ];
      case "night": {
        const { player, to, paid } = event;
        if (paid === 0) return [];
        const payee = to === null ? "" : ` to ${nameOf(game, to)}`;
        return [
          { at: whereIs(player), text: `−${money(paid)}${payee}`, player },
        ];
      }
      case "boughtHighway":
        return [
          {
            at: spotAt(middleOf(event.highway)),
            text: `${event.highway} −${money(event.price)}`,
            player: event.player,
          },
        ];
      case "boughtUpgrade":
        return [
          {
            at: whereIs(event.player),
            text: `−${money(event.price)}`,
            player: event.player,
          },
        ];
      case "runFinished":
        return [
          {
            at: whereIs(event.player),
            text: `+${money(event.prize)}`,
            player: event.player,
          },
        ];
      default:
        return [];
    }
  });
}
