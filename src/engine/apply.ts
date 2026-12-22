import { checkAction, upgradePrice } from "./check.ts";
import { legalActions } from "./legal.ts";
import { otherEnd } from "../data/railMap.ts";
import { allSettled, boardOf, hasRail, ownerOf } from "./network.ts";
import { winnersOf } from "./scoring.ts";
import { newTrain, starterPlayer } from "./setup.ts";
import { drawTicket } from "./tickets.ts";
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
  const { rules } = draft;
  draft.current = index;
  draft.phase = {
    kind: "turn",
    buildsLeft: player.hasCrew ? rules.buildsWithCrew : rules.buildsPerTurn,
    upgraded: false,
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
  const player = draft.players[draft.current]!;
  const cost =
    boardOf(draft).tracks.get(track)!.spaces * draft.rules.trackCostPerSpace;
  player.cash -= cost;
  player.ledger.track += cost;
  draft.owners[track] = player.id;
  if (draft.phase.kind === "starterTrack")
    startPick(draft, draft.phase.pick + 1);
};

/** Pays every ticket for the city the train is in. */
function deliver(player: Player, train: Train): void {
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
  deliver(player, train);
};

const claim: Apply<"claim"> = (draft, action) => {
  const train = draft.players[draft.current]!.trains[action.train]!;
  const board = boardOf(draft);
  for (const region of board.regions) {
    const offers = draft.offers[region]!;
    const slot = offers.findIndex((t) => t.id === action.ticket);
    if (slot < 0) continue;
    train.tickets.push(offers[slot]!);
    const [ticket, rng] = drawTicket(
      draft.rules,
      board,
      region,
      draft.nextTicketId++,
      draft.rng,
    );
    offers[slot] = ticket;
    draft.rng = rng;
    return;
  }
};

const build: Apply<"build"> = (draft, action) => {
  const player = draft.players[draft.current]!;
  const track = boardOf(draft).tracks.get(action.track)!;
  const cost = track.spaces * draft.rules.trackCostPerSpace;
  const newCities = [track.from, track.to].filter(
    (city) => !hasRail(draft, city),
  ).length;
  const grant = newCities * draft.rules.landGrant;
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
    if (draft.round >= (draft.finalRound ?? draft.rules.roundCap)) {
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
