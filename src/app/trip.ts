import type { CityId, TrackId } from "../data/railMap.ts";
import {
  boardOf,
  checkAction,
  ownerOf,
  planRoutes,
  type Action,
  type GameState,
  type RouteChoices,
} from "../engine/index.ts";

export type Selection =
  /** During a turn, somewhere to ride to. */
  { kind: "city"; city: CityId } | { kind: "track"; track: TrackId };

export type Trip = {
  train: number;
  stops: CityId[];
  choices: RouteChoices;
};

/** The routes a selection asks for, if any. */
export function tripFor(
  state: GameState,
  train: number,
  selection: Selection | null,
): Trip | null {
  if (selection?.kind !== "city") return null;
  const stops = [selection.city];
  const choices = planRoutes(state, train, stops);
  return choices && { train, stops, choices };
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
  { train, choices }: Trip,
  choice: keyof RouteChoices,
): { action: Action; stop?: undefined } | { stop: string; action?: undefined } {
  const player = state.players[state.current]!;
  const { position } = player.trains[train]!;
  let track: TrackId;
  if (position.at === "track") {
    track = position.track;
  } else {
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
