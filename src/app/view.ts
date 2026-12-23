import type { Point } from "../board/geometry.ts";
import { distance, type CityId, type TrackId } from "../data/railMap.ts";
import {
  boardOf,
  canFill,
  changesBetween,
  payFor,
  type Action,
  type GameChange,
  type GameState,
  type Order,
  type PlayerId,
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

export type OpenOrder = {
  city: CityId;
  order: Order;
  pay: number;
  away: number;
  /** The viewer's selected train holds enough. */
  ready: boolean;
};

/** Ready ones first, then nearest. */
export function openOrders(
  game: GameState,
  train: number,
  seat = viewerOf(game),
): OpenOrder[] {
  const board = boardOf(game);
  const player = game.players[seat]!;
  const held = player.trains[train];
  const awayFrom = (city: CityId): number => {
    const position = held?.position;
    if (!position) return 0;
    return position.at === "city"
      ? distance(board, position.city, city)
      : position.left + distance(board, position.to, city);
  };
  return [...board.cities.keys()]
    .map((city) => {
      const order = game.orders[city]!;
      return {
        city,
        order,
        pay: payFor(game, player.id, order),
        away: awayFrom(city),
        ready: held !== undefined && canFill(held, order),
      };
    })
    .sort(
      (a, b) =>
        Number(b.ready) - Number(a.ready) ||
        a.away - b.away ||
        a.city.localeCompare(b.city),
    );
}

/** Money shown rising from the board. */
export type Float = { at: Point; text: string; player: PlayerId };

export function floatsBetween(
  before: GameState,
  after: GameState,
  action: Action,
): Float[] {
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
  /** Where the train that acted was. */
  const position = "train" in action ? trains[action.train]?.position : null;
  const city = position?.at === "city" ? position.city : null;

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
      case "filled": {
        const { player, city: to, pay } = change;
        return [{ at: cityAt(to), text: `+${money(pay)}`, player }];
      }
      case "toll": {
        const text = `−${money(change.amount)} toll`;
        return city ? [{ at: cityAt(city), text, player: change.from }] : [];
      }
      case "upgraded": {
        const text = `−${money(change.cost)}`;
        return city ? [{ at: cityAt(city), text, player: change.player }] : [];
      }
      default:
        return [];
    }
  };
  return changesBetween(before, after).flatMap(floatFor);
}
