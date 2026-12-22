import { boardOf, networkOf, ownerOf } from "./network.ts";
import type {
  Action,
  ErrorCode,
  GameError,
  GameState,
  Phase,
  Player,
} from "./types.ts";

type ActionType = Action["type"];
type Check<T extends ActionType> = (
  state: GameState,
  player: Player,
  action: Extract<Action, { type: T }>,
) => GameError | null;

const fail = (code: ErrorCode, message: string): GameError => ({
  code,
  message,
});

const chooseHome: Check<"chooseHome"> = (state, _player, { city }) => {
  if (!boardOf(state).cities.has(city))
    return fail("invalid-target", "That city is not on the board.");
  if (state.players.some((p) => p.home === city))
    return fail("invalid-target", "That city is already someone's home.");
  return null;
};

const placeStarter: Check<"placeStarter"> = (state, player, action) => {
  const track = boardOf(state).tracks.get(action.track);
  if (!track) return fail("invalid-target", "That track is not on the board.");
  if (ownerOf(state, track.id) !== null)
    return fail("invalid-target", "That track is already built.");
  const network = networkOf(state, player.id);
  if (!network.has(track.from) && !network.has(track.to))
    return fail("not-allowed", "A starter track must touch your network.");
  if (player.cash < track.spaces * state.rules.trackCostPerSpace)
    return fail("cannot-afford", "You cannot afford that track.");
  return null;
};

const phaseFor: Record<ActionType, Phase["kind"]> = {
  chooseHome: "chooseHome",
  placeStarter: "starterTrack",
  move: "turn",
  claim: "turn",
  build: "turn",
  upgrade: "turn",
  endTurn: "turn",
};

const checks: { [T in ActionType]?: Check<T> } = { chooseHome, placeStarter };

/** Null means allowed. */
export function checkAction(
  state: GameState,
  action: Action,
): GameError | null {
  if (state.phase.kind === "gameOver")
    return fail("game-over", "The game is over.");
  const player = state.players[state.current]!;
  if (action.player !== player.id)
    return fail("not-your-turn", "It is not your turn.");
  if (!Object.hasOwn(phaseFor, action.type))
    return fail("not-allowed", "Unknown action.");
  if (phaseFor[action.type] !== state.phase.kind)
    return fail("wrong-phase", "You cannot do that now.");
  const check = checks[action.type] as Check<ActionType> | undefined;
  if (!check) return fail("not-allowed", "You cannot do that yet.");
  return check(state, player, action);
}
