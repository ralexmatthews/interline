import { boardOf, networkOf, ownerOf } from "./network.ts";
import type {
  Action,
  ErrorCode,
  GameError,
  GameState,
  Phase,
  Player,
  Train,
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

const trainAt = (player: Player, index: number): Train | undefined =>
  Number.isInteger(index) ? player.trains[index] : undefined;

const move: Check<"move"> = (state, player, action) => {
  const train = trainAt(player, action.train);
  if (!train) return fail("invalid-target", "You do not have that train.");
  const track = boardOf(state).tracks.get(action.track);
  if (!track) return fail("invalid-target", "That track is not on the board.");
  const { position } = train;
  if (position.at === "track") {
    if (position.track !== track.id)
      return fail("not-allowed", "That train must finish its track first.");
  } else if (track.from !== position.city && track.to !== position.city) {
    return fail("invalid-target", "That track does not leave from this city.");
  }
  const owner = ownerOf(state, track.id);
  if (owner === null) return fail("not-allowed", "That track is not built.");
  if (train.movesLeft <= 0)
    return fail("not-allowed", "That train has no moves left.");
  const entering = position.at === "city" && owner !== player.id;
  if (entering && player.cash < state.rules.toll)
    return fail("cannot-afford", "You cannot afford the toll.");
  return null;
};

const claim: Check<"claim"> = (state, player, action) => {
  const train = trainAt(player, action.train);
  if (!train) return fail("invalid-target", "You do not have that train.");
  const ticket = Object.values(state.offers)
    .flat()
    .find((t) => t.id === action.ticket);
  if (!ticket)
    return fail("invalid-target", "That ticket is no longer on offer.");
  const { position } = train;
  if (position.at !== "city" || position.city !== ticket.from)
    return fail("not-allowed", "That train is not where the ticket starts.");
  if (train.tickets.length >= train.slots)
    return fail("not-allowed", "That train cannot hold another ticket.");
  return null;
};

const endTurn: Check<"endTurn"> = () => null;

const phaseFor: Record<ActionType, Phase["kind"]> = {
  chooseHome: "chooseHome",
  placeStarter: "starterTrack",
  move: "turn",
  claim: "turn",
  build: "turn",
  upgrade: "turn",
  endTurn: "turn",
};

const checks: { [T in ActionType]?: Check<T> } = {
  chooseHome,
  placeStarter,
  move,
  claim,
  endTurn,
};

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
