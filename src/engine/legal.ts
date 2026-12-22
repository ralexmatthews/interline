import { checkAction } from "./check.ts";
import { boardOf } from "./network.ts";
import type { Action, GameState, Phase, PlayerId } from "./types.ts";

type Candidates = (state: GameState, player: PlayerId) => Action[];

const candidates: Record<Phase["kind"], Candidates> = {
  chooseHome: (state, player) =>
    [...boardOf(state).cities.keys()].map((city) => ({
      type: "chooseHome",
      player,
      city,
    })),
  starterTrack: (state, player) =>
    [...boardOf(state).tracks.keys()].map((track) => ({
      type: "placeStarter",
      player,
      track,
    })),
  turn: () => [],
  gameOver: () => [],
};

/** For the current player; empty when the game is over. */
export function legalActions(state: GameState): Action[] {
  const player = state.players[state.current]!.id;
  return candidates[state.phase.kind](state, player).filter(
    (action) => checkAction(state, action) === null,
  );
}
