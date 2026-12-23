import { checkAction, UPGRADES } from "./check.ts";
import { boardOf } from "./network.ts";
import type { Action, GameState, Phase, PlayerId } from "./types.ts";

type Candidates = (state: GameState, player: PlayerId) => Action[];

function turnActions(state: GameState, player: PlayerId): Action[] {
  const { tracks: allTracks, tracksAt } = boardOf(state);
  const offers = Object.values(state.offers).flat();
  const actions: Action[] = [];
  const { trains } = state.players[state.current]!;
  trains.forEach(({ position, cargo: aboard }, train) => {
    const tracks =
      position.at === "city" ? tracksAt.get(position.city)! : [position.track];
    for (const track of tracks)
      actions.push({ type: "move", player, train, track });
    for (const { id } of offers)
      actions.push({ type: "claim", player, train, ticket: id });
    actions.push({ type: "load", player, train });
    actions.push({ type: "deliver", player, train });
    for (const cargo of new Set(aboard))
      actions.push({ type: "dump", player, train, cargo });
    for (const upgrade of UPGRADES)
      actions.push({ type: "upgrade", player, train, upgrade });
  });
  for (const track of allTracks.keys())
    actions.push({ type: "build", player, track });
  actions.push({ type: "endTurn", player });
  return actions;
}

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
  turn: turnActions,
  gameOver: () => [],
};

/** For the current player; empty when the game is over. */
export function legalActions(state: GameState): Action[] {
  const player = state.players[state.current]!.id;
  return candidates[state.phase.kind](state, player).filter(
    (action) => checkAction(state, action) === null,
  );
}
