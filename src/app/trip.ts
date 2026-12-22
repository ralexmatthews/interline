import type { CityId, TrackId } from "../data/railMap.ts";
import {
  boardOf,
  checkAction,
  findOffer,
  ownerOf,
  planRoutes,
  type Action,
  type GameState,
  type RouteChoices,
  type Ticket,
  type TicketId,
} from "../engine/index.ts";

export type Selection =
  /** During a turn, somewhere to ride to. */
  | { kind: "city"; city: CityId }
  | { kind: "track"; track: TrackId }
  | { kind: "ticket"; ticket: TicketId };

/** `train` is null for a ticket on offer. */
export type FoundTicket = {
  ticket: Ticket;
  player: number | null;
  train: number | null;
};

export function findTicket(state: GameState, id: TicketId): FoundTicket | null {
  const offer = findOffer(state, id);
  if (offer) return { ticket: offer.ticket, player: null, train: null };
  for (const [player, { trains }] of state.players.entries())
    for (const [train, { tickets }] of trains.entries()) {
      const ticket = tickets.find((t) => t.id === id);
      if (ticket) return { ticket, player, train };
    }
  return null;
}

export type Trip = {
  train: number;
  stops: CityId[];
  /** Still to be claimed on the way. */
  pickup: Ticket | null;
  choices: RouteChoices;
};

/** The routes a selection asks for, if any. */
export function tripFor(
  state: GameState,
  selectedTrain: number,
  selection: Selection | null,
): Trip | null {
  let train = selectedTrain;
  let pickup: Ticket | null = null;
  let stops: CityId[];
  if (selection?.kind === "city") {
    stops = [selection.city];
  } else if (selection?.kind === "ticket") {
    const found = findTicket(state, selection.ticket);
    if (!found) return null;
    if (found.train === null) {
      pickup = found.ticket;
      stops = [pickup.from, pickup.to];
    } else {
      if (found.player !== state.current) return null;
      train = found.train;
      stops = [found.ticket.to];
    }
  } else return null;
  const choices = planRoutes(state, train, stops);
  return choices && { train, stops, pickup, choices };
}

/** The end of a built track that means riding along it. */
export function farEnd(
  state: GameState,
  train: number,
  track: TrackId,
): CityId {
  const { from, to } = boardOf(state).tracks.get(track)!;
  const position = state.players[state.current]!.trains[train]?.position;
  if (position?.at === "track" && position.track === track) return position.to;
  const away = (city: CityId) =>
    planRoutes(state, train, [city])?.fastest.spaces ?? 0;
  return away(from) > away(to) ? from : to;
}

/** The next move along a route, or why the train has to stop. */
export function nextMove(
  state: GameState,
  { train, pickup, choices }: Trip,
  choice: keyof RouteChoices,
): { action: Action; stop?: undefined } | { stop: string; action?: undefined } {
  const player = state.players[state.current]!;
  const { position } = player.trains[train]!;
  let track: TrackId;
  if (position.at === "track") {
    track = position.track;
  } else {
    if (pickup && position.city === pickup.from)
      return { stop: "Claim the ticket first." };
    const step = choices[choice].steps[0];
    if (!step) return { stop: "The train is there." };
    track = step.track;
    if (ownerOf(state, track) === null)
      return { stop: `The track to ${step.to} is not built yet.` };
  }
  const action: Action = { type: "move", player: player.id, train, track };
  const error = checkAction(state, action);
  return error ? { stop: error.message } : { action };
}
