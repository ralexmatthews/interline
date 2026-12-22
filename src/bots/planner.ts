import { distance, type CityId } from "../data/railMap.ts";
import {
  boardOf,
  type GameState,
  type Ticket,
  type TicketId,
} from "../engine/index.ts";
import {
  cityPositions,
  routeFinder,
  routeTo,
  turnsLeft,
  type Route,
  type RouteMode,
} from "./routes.ts";
import { STYLES, type BotStyle } from "./styles.ts";

/** Tried in order until one gives a plan. */
const MODES: RouteMode[] = ["normal", "noBuild", "desperate"];
/** A desperate bot accepts plans that lose up to this much per space. */
const DESPERATE_SCORE = -80;
/** Added to a plan's time, so tiny trips do not always win. */
const EXTRA_TIME = 1.5;
/** Favors the last target, so trains do not dither. */
const KEEP_TARGET = 1.3;
/** Farthest a train goes to pick up a ticket, in spaces. */
const MAX_PICKUP_DISTANCE = 12;

export type Plan = {
  target: CityId;
  /** Set when the plan is to claim this ticket at `target`. */
  pickup: TicketId | null;
  route: Route;
};

/** `value` is what the bot thinks the pay is worth. */
type Delivery = { city: number; pay: number; value: number };
/** A face-up ticket the train could claim at `from`. */
type Offer = { id: TicketId; from: number; delivery: Delivery };
type Progress = {
  at: number;
  /** One bit per held ticket. */
  delivered: number;
  offer: "open" | "claimed" | "delivered";
  time: number;
  cost: number;
  cash: number;
  earned: number;
  first: { city: number; pickup: TicketId | null } | null;
};

/**
 * Plans for the current player's train, which must be in a city.
 * `otherTarget` is where the player's other train is heading.
 */
export function planTrain(
  state: GameState,
  train: number,
  style: BotStyle,
  lastTarget: CityId | null,
  otherTarget: CityId | null = null,
): Plan | null {
  for (const mode of MODES) {
    const plan = planInMode(state, train, style, lastTarget, otherTarget, mode);
    if (plan) return plan;
  }
  return null;
}

function planInMode(
  state: GameState,
  trainIndex: number,
  style: BotStyle,
  lastTarget: CityId | null,
  otherTarget: CityId | null,
  mode: RouteMode,
): Plan | null {
  const player = state.players[state.current]!;
  const train = player.trains[trainIndex]!;
  if (train.position.at !== "city")
    throw new Error("Only a train in a city can be planned for");
  const { city } = train.position;
  const board = boardOf(state);
  const positions = cityPositions(board);
  const position = (id: CityId) => positions.get(id)!;
  const routesAt = routeFinder(state, player.id, style, mode);
  const spacesLeft = train.movesLeft + (turnsLeft(state) - 1) * train.speed;
  const keep = lastTarget === null ? -1 : position(lastTarget);
  const held = train.tickets.map(({ to, payout }): Delivery => ({
    city: position(to),
    pay: payout,
    value: payout,
  }));

  let bestScore = mode === "desperate" ? DESPERATE_SCORE : 0;
  let best: Progress["first"] = null;

  const travel = (
    from: Progress,
    to: number,
    pickup: TicketId | null,
  ): Progress | null => {
    const routes = routesAt(from.at);
    const time = from.time + routes.time[to]!;
    const cash = from.cash - routes.cash[to]!;
    if (time > spacesLeft || cash < 0) return null;
    return {
      ...from,
      at: to,
      time,
      cash,
      cost: from.cost + routes.value[to]!,
      first: from.first ?? { city: to, pickup },
    };
  };

  /** Tries every order of the stops still to make. */
  const explore = (from: Progress, offer: Offer | null): void => {
    const deliver = (
      { city: to, pay, value }: Delivery,
      done: Partial<Progress>,
    ): void => {
      const next = travel(from, to, null);
      if (!next) return;
      next.cash += pay;
      next.earned += value;
      let score = (next.earned - next.cost) / (next.time + EXTRA_TIME);
      if (next.first!.city === keep) score *= KEEP_TARGET;
      if (score > bestScore) {
        bestScore = score;
        best = next.first;
      }
      explore({ ...next, ...done }, offer);
    };

    held.forEach((delivery, i) => {
      const bit = 1 << i;
      if (!(from.delivered & bit))
        deliver(delivery, { delivered: from.delivered | bit });
    });
    if (!offer) return;
    if (from.offer === "open") {
      const next = travel(from, offer.from, offer.id);
      if (next) explore({ ...next, offer: "claimed" }, offer);
    } else if (from.offer === "claimed") {
      deliver(offer.delivery, { offer: "delivered" });
    }
  };

  const start: Progress = {
    at: position(city),
    delivered: 0,
    offer: "open",
    time: 0,
    cost: 0,
    cash: player.cash,
    earned: 0,
    first: null,
  };
  const { longTicketValue, shortTicketValue } = STYLES[style];
  const worthPlanning = ({ from, spaces }: Ticket): boolean => {
    if (from === otherTarget && from !== city) return false;
    const away = distance(board, city, from);
    return away <= MAX_PICKUP_DISTANCE && away + spaces <= spacesLeft;
  };

  explore(start, null);
  if (train.tickets.length < train.slots) {
    for (const region of board.regions) {
      for (const ticket of state.offers[region]!) {
        if (!worthPlanning(ticket)) continue;
        const { id, from, to, spaces, payout } = ticket;
        const isLong = spaces >= state.rules.longTicketFrom;
        explore(start, {
          id,
          from: position(from),
          delivery: {
            city: position(to),
            pay: payout,
            value: payout * (isLong ? longTicketValue : shortTicketValue),
          },
        });
      }
    }
  }

  if (!best) return null;
  const { city: target, pickup } = best as NonNullable<Progress["first"]>;
  return {
    target: [...positions.keys()][target]!,
    pickup,
    route: routeTo(routesAt(start.at), target),
  };
}
