import { CITIES, spotAt } from "../data/highwayMap.ts";
import { checkAction } from "./check.ts";
import { nightsAt, unsold } from "./highways.ts";
import { UPGRADES } from "./rules.ts";
import type { Action, GameState } from "./types.ts";

function candidates(state: GameState): Action[] {
  const { id: player, at } = state.players[state.current]!;
  switch (state.phase.kind) {
    case "gameOver":
      return [];
    case "chooseStart":
      return CITIES.map((city) => ({ type: "chooseStart", player, city }));
    case "turn":
      return [
        ...spotAt(at!).next.map((to): Action => ({
          type: "drive",
          player,
          to,
        })),
        { type: "pickUp", player },
        { type: "startRun", player },
        ...unsold(state).map((highway): Action => ({
          type: "buyHighway",
          player,
          highway,
        })),
        ...UPGRADES.map((upgrade): Action => ({
          type: "buyUpgrade",
          player,
          upgrade,
        })),
        ...nightsAt(state, player, at!).map(({ highway }): Action => ({
          type: "endDay",
          player,
          highway,
        })),
      ];
  }
}

/** For the current player; empty when the game is over. */
export const legalActions = (state: GameState): Action[] =>
  candidates(state).filter((action) => checkAction(state, action) === null);
