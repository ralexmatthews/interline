import type { Point } from "../board/geometry.ts";
import { distance, type CityId, type TrackId } from "../data/railMap.ts";
import {
  boardOf,
  changesBetween,
  type GameChange,
  type GameState,
  type PlayerId,
  type Ticket,
  type TicketId,
} from "../engine/index.ts";
import { money } from "../ui/describe.ts";

/** The seat of the person looking: playing now, or the last who did. */
export function viewerOf({ players, current }: GameState): number {
  for (let back = 0; back < players.length; back++) {
    const seat = (current - back + players.length) % players.length;
    if (players[seat]!.bot === null) return seat;
  }
  return current;
}

/** A city that a ticket is being carried to. */
export type Goal = {
  city: CityId;
  player: PlayerId;
  payout: number;
  ticket: TicketId;
  mine: boolean;
};

export function goalsFor(game: GameState, viewer: number): Goal[] {
  return game.players.flatMap((player, seat) =>
    player.trains.flatMap(({ tickets }) =>
      tickets.map(({ id, to, payout }) => ({
        city: to,
        player: player.id,
        payout,
        ticket: id,
        mine: seat === viewer,
      })),
    ),
  );
}

export type Station = { city: CityId; away: number; tickets: Ticket[] };

/** Every ticket on offer, by how far its city is from the viewer's train. */
export function nearestFirst(
  game: GameState,
  train: number,
  seat = viewerOf(game),
): Station[] {
  const board = boardOf(game);
  const position = game.players[seat]!.trains[train]?.position;
  const awayFrom = (city: CityId): number => {
    if (!position) return 0;
    return position.at === "city"
      ? distance(board, position.city, city)
      : position.left + distance(board, position.to, city);
  };
  const stations = new Map<CityId, Station>();
  for (const ticket of Object.values(game.offers).flat()) {
    const { from } = ticket;
    const station = stations.get(from) ?? {
      city: from,
      away: awayFrom(from),
      tickets: [],
    };
    station.tickets.push(ticket);
    stations.set(from, station);
  }
  for (const { tickets } of stations.values())
    tickets.sort((a, b) => b.payout - a.payout);
  return [...stations.values()].sort(
    (a, b) => a.away - b.away || a.city.localeCompare(b.city),
  );
}

/** Money shown rising from the board. */
export type Float = { at: Point; text: string; player: PlayerId };

export function floatsBetween(before: GameState, after: GameState): Float[] {
  const board = boardOf(after);
  const { trains } = before.players[before.current]!;
  const cityAt = (id: CityId): Point => {
    const { x, y } = board.cities.get(id)!;
    return { x, y };
  };
  const middleOf = (id: TrackId): Point => {
    const { from, to } = board.tracks.get(id)!;
    const [a, b] = [cityAt(from), cityAt(to)];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const cityOf = (index: number): CityId | null => {
    const position = trains[index]?.position;
    return position?.at === "city" ? position.city : null;
  };
  const movedFrom = (): CityId | null =>
    cityOf(
      trains.findIndex(
        ({ movesLeft }, i) =>
          movesLeft !== after.players[before.current]!.trains[i]!.movesLeft,
      ),
    );
  const workshop = (): CityId | null =>
    [...trains.keys()]
      .map(cityOf)
      .find((city) => city !== null && board.cities.get(city)!.isCapital) ??
    null;

  const floatFor = (change: GameChange): Float[] => {
    switch (change.kind) {
      case "built": {
        const { player, track, cost, grant } = change;
        const text = `−${money(cost)}`;
        return [
          {
            at: middleOf(track),
            text: grant > 0 ? `${text}, +${money(grant)} grant` : text,
            player,
          },
        ];
      }
      case "delivered": {
        const { player, ticket } = change;
        const text = `+${money(ticket.payout)}`;
        return [{ at: cityAt(ticket.to), text, player }];
      }
      case "toll": {
        const city = movedFrom();
        const text = `−${money(change.amount)} toll`;
        return city ? [{ at: cityAt(city), text, player: change.from }] : [];
      }
      case "upgraded": {
        const city = workshop();
        const text = `−${money(change.cost)}`;
        return city ? [{ at: cityAt(city), text, player: change.player }] : [];
      }
      default:
        return [];
    }
  };
  return changesBetween(before, after).flatMap(floatFor);
}
