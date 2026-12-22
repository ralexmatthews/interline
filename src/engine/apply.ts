import { checkAction } from "./check.ts";
import { legalActions } from "./legal.ts";
import { boardOf } from "./network.ts";
import { newTrain, starterPlayer } from "./setup.ts";
import type { Action, ApplyResult, GameState } from "./types.ts";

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

const appliers: { [T in ActionType]?: Apply<T> } = {
  chooseHome,
  placeStarter,
};

export function applyAction(state: GameState, action: Action): ApplyResult {
  const error = checkAction(state, action);
  if (error) return { error };
  const draft = structuredClone(state);
  const apply = appliers[action.type] as Apply<ActionType>;
  apply(draft, action);
  return { state: draft };
}
