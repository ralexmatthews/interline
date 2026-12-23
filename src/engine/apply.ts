import { checkAction, upgradePrice } from "./check.ts";
import { legalActions } from "./legal.ts";
import { otherEnd, type Cargo, type CityId } from "../data/railMap.ts";
import { allSettled, boardOf, grantFor, ownerOf } from "./network.ts";
import { drawOrder, payFor } from "./orders.ts";
import { buildsPerTurn, trackCost } from "./rules.ts";
import { winnersOf } from "./scoring.ts";
import { newTrain, starterPlayer } from "./setup.ts";
import { drawTicket, findOffer } from "./tickets.ts";
import type { Action, ApplyResult, GameState, Player, Train } from "./types.ts";

type ActionType = Action["type"];
/** Changes `draft`, which has already passed the check. */
type Apply<T extends ActionType> = (
  draft: GameState,
  action: Extract<Action, { type: T }>,
) => void;

/** Resets the player's moves and builds. */
function startTurn(draft: GameState, index: number): void {
  const player = draft.players[index]!;
  draft.current = index;
  draft.phase = {
    kind: "turn",
    buildsLeft: buildsPerTurn(draft.rules, player),
    upgraded: false,
    taken: {},
  };
  for (const train of player.trains) train.movesLeft = train.speed;
}

/** Moves to the first pick from `from` that can be made, else to round 1. */
function startPick(draft: GameState, from: number): void {
  const players = draft.players.length;
  for (let pick = from; pick < players * draft.rules.starterTracks; pick++) {
    draft.current = starterPlayer(pick, players);
    draft.phase = { kind: "starterTrack", pick };
    if (legalActions(draft).length > 0) return;
  }
  draft.round = 1;
  startTurn(draft, 0);
}

const chooseHome: Apply<"chooseHome"> = (draft, { city }) => {
  const player = draft.players[draft.current]!;
  player.home = city;
  player.trains.push(newTrain(draft.rules, city));
  if (draft.current + 1 < draft.players.length) draft.current++;
  else startPick(draft, 0);
};

const placeStarter: Apply<"placeStarter"> = (draft, { track }) => {
  draft.owners[track] = draft.players[draft.current]!.id;
  if (draft.phase.kind === "starterTrack")
    startPick(draft, draft.phase.pick + 1);
};

/** Pays every ticket for the city the train is in. */
function deliverTickets(player: Player, train: Train): void {
  const { position } = train;
  if (position.at !== "city") return;
  for (const ticket of train.tickets) {
    if (ticket.to !== position.city) continue;
    player.cash += ticket.payout;
    player.ledger.tickets += ticket.payout;
    player.delivered++;
  }
  train.tickets = train.tickets.filter((t) => t.to !== position.city);
}

const move: Apply<"move"> = (draft, action) => {
  const player = draft.players[draft.current]!;
  const train = player.trains[action.train]!;
  const track = boardOf(draft).tracks.get(action.track)!;
  const { position } = train;

  let to;
  let left;
  if (position.at === "track") {
    ({ to, left } = position);
  } else {
    to = otherEnd(track, position.city);
    left = track.spaces;
    const owner = ownerOf(draft, track.id)!;
    if (owner !== player.id) {
      const { toll } = draft.rules;
      const payee = draft.players.find((p) => p.id === owner)!;
      player.cash -= toll;
      player.ledger.tollsPaid += toll;
      payee.cash += toll;
      payee.ledger.tollsReceived += toll;
    }
  }

  const spaces = Math.min(train.movesLeft, left);
  train.movesLeft -= spaces;
  left -= spaces;
  train.position =
    left === 0
      ? { at: "city", city: to }
      : { at: "track", track: track.id, to, left };
  deliverTickets(player, train);
};

const claim: Apply<"claim"> = (draft, action) => {
  const train = draft.players[draft.current]!.trains[action.train]!;
  const { region, slot, ticket } = findOffer(draft, action.ticket)!;
  train.tickets.push(ticket);
  const [dealt, rng] = drawTicket(
    draft.rules,
    boardOf(draft),
    ticket.from,
    draft.nextTicketId++,
    draft.rng,
  );
  draft.offers[region]![slot] = dealt;
  draft.rng = rng;
};

/** The city a train is in; the check has made sure it is in one. */
function cityOf({ position }: Train): CityId {
  if (position.at !== "city") throw new Error("That train is not in a city.");
  return position.city;
}

const load: Apply<"load"> = (draft, action) => {
  const train = draft.players[draft.current]!.trains[action.train]!;
  const city = cityOf(train);
  train.cargo.push(boardOf(draft).cities.get(city)!.makes);
  if (draft.phase.kind === "turn")
    draft.phase.taken[city] = (draft.phase.taken[city] ?? 0) + 1;
};

const dropLoad = (train: Train, cargo: Cargo): void => {
  train.cargo.splice(train.cargo.indexOf(cargo), 1);
};

const deliver: Apply<"deliver"> = (draft, action) => {
  const player = draft.players[draft.current]!;
  const train = player.trains[action.train]!;
  const city = cityOf(train);
  const order = draft.orders[city]!;
  const pay = payFor(draft, player.id, order);
  for (let i = 0; i < order.loads; i++) dropLoad(train, order.cargo);
  player.cash += pay;
  player.ledger.deliveries += pay;
  player.delivered += order.loads;
  const { makes } = boardOf(draft).cities.get(city)!;
  const [next, rng] = drawOrder(draft.rules, makes, order.cargo, draft.rng);
  draft.orders[city] = next;
  draft.rng = rng;
};

const dump: Apply<"dump"> = (draft, action) => {
  const train = draft.players[draft.current]!.trains[action.train]!;
  dropLoad(train, action.cargo);
};

const build: Apply<"build"> = (draft, action) => {
  const player = draft.players[draft.current]!;
  const track = boardOf(draft).tracks.get(action.track)!;
  const cost = trackCost(draft.rules, track);
  const grant = grantFor(draft, track.id);
  player.cash += grant - cost;
  player.ledger.track += cost;
  player.ledger.grants += grant;
  draft.owners[track.id] = player.id;
  if (draft.phase.kind === "turn") draft.phase.buildsLeft--;
  if (draft.spikeBy === null && allSettled(draft)) {
    draft.spikeBy = player.id;
    draft.finalRound = draft.round + 1;
  }
};

const upgrade: Apply<"upgrade"> = (draft, action) => {
  const player = draft.players[draft.current]!;
  const train = player.trains[action.train]!;
  const { rules } = draft;
  const price = upgradePrice(rules, player, train, action.upgrade)!;
  player.cash -= price;
  player.ledger.upgrades += price;
  if (draft.phase.kind === "turn") draft.phase.upgraded = true;

  switch (action.upgrade) {
    case "speed":
      train.speed = rules.speeds[rules.speeds.indexOf(train.speed) + 1]!;
      break;
    case "slot":
      train.slots++;
      break;
    case "crew":
      player.hasCrew = true;
      break;
    case "train":
      player.trains.push(newTrain(rules, player.home!));
      break;
  }
};

const endTurn: Apply<"endTurn"> = (draft) => {
  const next = (draft.current + 1) % draft.players.length;
  if (next === 0) {
    if (draft.finalRound !== null && draft.round >= draft.finalRound) {
      draft.phase = { kind: "gameOver", winners: winnersOf(draft) };
      return;
    }
    draft.round++;
  }
  startTurn(draft, next);
};

const appliers: { [T in ActionType]: Apply<T> } = {
  chooseHome,
  placeStarter,
  move,
  claim,
  load,
  deliver,
  dump,
  build,
  upgrade,
  endTurn,
};

export function applyAction(state: GameState, action: Action): ApplyResult {
  const error = checkAction(state, action);
  if (error) return { error };
  const draft = structuredClone(state);
  const apply = appliers[action.type] as Apply<ActionType>;
  apply(draft, action);
  return { state: draft };
}
