import { CARGOS } from "../data/railMap.ts";
import { boardOf, networkOf, ownerOf } from "./network.ts";
import { canFill, loadsLeft } from "./orders.ts";
import { trackCost, type Rules } from "./rules.ts";
import type {
  Action,
  ErrorCode,
  GameError,
  GameState,
  Phase,
  Player,
  Train,
  Upgrade,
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
  const target = boardOf(state).cities.get(city);
  if (!target) return fail("invalid-target", "That city is not on the board.");
  if (!target.isCapital)
    return fail("invalid-target", "Your home must be a capital.");
  if (state.players.some((p) => p.home === city))
    return fail("invalid-target", "That city is already someone's home.");
  return null;
};

const placeStarter: Check<"placeStarter"> = (state, player, action) => {
  const { cities, tracks } = boardOf(state);
  const track = tracks.get(action.track);
  if (!track) return fail("invalid-target", "That track is not on the board.");
  if (ownerOf(state, track.id) !== null)
    return fail("invalid-target", "That track is already built.");
  const network = networkOf(state, player.id);
  if (!network.has(track.from) && !network.has(track.to))
    return fail(
      "not-allowed",
      "A starter track must touch your home or your own track.",
    );
  const { region } = cities.get(player.home!)!;
  if ([track.from, track.to].some((c) => cities.get(c)!.region !== region))
    return fail(
      "not-allowed",
      "A starter track must stay inside your home region.",
    );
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

const load: Check<"load"> = (state, player, action) => {
  const train = trainAt(player, action.train);
  if (!train) return fail("invalid-target", "You do not have that train.");
  const { position } = train;
  if (position.at !== "city")
    return fail("not-allowed", "That train is not in a city.");
  if (train.cargo.length >= train.slots)
    return fail("not-allowed", "That train has no room left.");
  const { city } = position;
  if (loadsLeft(state, city) === 0) {
    const { makes } = boardOf(state).cities.get(city)!;
    return fail(
      "not-allowed",
      `${city} has no more ${makes} for you this turn.`,
    );
  }
  return null;
};

const deliver: Check<"deliver"> = (state, player, action) => {
  const train = trainAt(player, action.train);
  if (!train) return fail("invalid-target", "You do not have that train.");
  const { position } = train;
  if (position.at !== "city")
    return fail("not-allowed", "That train is not in a city.");
  const order = state.orders[position.city]!;
  if (!canFill(train, order)) {
    const loads = order.loads === 1 ? "load" : "loads";
    return fail(
      "not-allowed",
      `${position.city} wants ${order.loads} ${loads} of ${order.cargo}.`,
    );
  }
  return null;
};

const dump: Check<"dump"> = (_state, player, action) => {
  const train = trainAt(player, action.train);
  if (!train) return fail("invalid-target", "You do not have that train.");
  if (typeof action.cargo !== "string" || !CARGOS.includes(action.cargo))
    return fail("invalid-target", "There is no such cargo.");
  if (!train.cargo.includes(action.cargo))
    return fail("not-allowed", `That train carries no ${action.cargo}.`);
  return null;
};

const build: Check<"build"> = (state, player, action) => {
  const track = boardOf(state).tracks.get(action.track);
  if (!track) return fail("invalid-target", "That track is not on the board.");
  if (ownerOf(state, track.id) !== null)
    return fail("invalid-target", "That track is already built.");
  if (state.phase.kind === "turn" && state.phase.buildsLeft <= 0)
    return fail("not-allowed", "You have no builds left this turn.");
  const reach = networkOf(state, player.id);
  for (const { position } of player.trains)
    if (position.at === "city") reach.add(position.city);
  if (!reach.has(track.from) && !reach.has(track.to))
    return fail(
      "not-allowed",
      "A track must touch your network or one of your trains.",
    );
  const cost = trackCost(state.rules, track);
  if (player.cash < cost)
    return fail("cannot-afford", `You need $${cost} in cash.`);
  return null;
};

type UpgradePrice = (
  rules: Rules,
  player: Player,
  train: Train,
) => number | null;

const upgradePrices: Record<Upgrade, UpgradePrice> = {
  speed: (rules, _player, train) => {
    const step = rules.speeds.indexOf(train.speed);
    return rules.speedCosts[step] ?? null;
  },
  slot: (rules, _player, train) =>
    train.slots < rules.maxSlots ? rules.slotCost : null,
  crew: (rules, player) => (player.hasCrew ? null : rules.crewCost),
  train: (rules, player) =>
    player.trains.length < rules.maxTrains ? rules.secondTrainCost : null,
};

const maxedOut: Record<Upgrade, string> = {
  speed: "That train is already at top speed.",
  slot: "That train already has every cargo slot.",
  crew: "You already have a second crew.",
  train: "You already have the most trains allowed.",
};

export const UPGRADES = Object.keys(upgradePrices) as Upgrade[];

/** Null when there is nothing left to buy. */
export function upgradePrice(
  rules: Rules,
  player: Player,
  train: Train,
  upgrade: Upgrade,
): number | null {
  return upgradePrices[upgrade](rules, player, train);
}

const upgrade: Check<"upgrade"> = (state, player, action) => {
  const train = trainAt(player, action.train);
  if (!train) return fail("invalid-target", "You do not have that train.");
  if (
    typeof action.upgrade !== "string" ||
    !Object.hasOwn(upgradePrices, action.upgrade)
  )
    return fail("invalid-target", "There is no such upgrade.");
  if (state.phase.kind === "turn" && state.phase.upgraded)
    return fail("not-allowed", "You have already upgraded this turn.");
  if (train.position.at !== "city")
    return fail("not-allowed", "That train is not in a city.");
  const price = upgradePrice(state.rules, player, train, action.upgrade);
  if (price === null) return fail("not-allowed", maxedOut[action.upgrade]);
  if (player.cash < price)
    return fail("cannot-afford", "You cannot afford that upgrade.");
  return null;
};

const endTurn: Check<"endTurn"> = () => null;

const phaseFor: Record<ActionType, Phase["kind"]> = {
  chooseHome: "chooseHome",
  placeStarter: "starterTrack",
  move: "turn",
  load: "turn",
  deliver: "turn",
  dump: "turn",
  build: "turn",
  upgrade: "turn",
  endTurn: "turn",
};

const checks: { [T in ActionType]: Check<T> } = {
  chooseHome,
  placeStarter,
  move,
  load,
  deliver,
  dump,
  build,
  upgrade,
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
  // Actions can come from outside, so the types are not guaranteed.
  if (typeof action !== "object" || action === null)
    return fail("not-allowed", "Unknown action.");
  if (action.player !== player.id)
    return fail("not-your-turn", "It is not your turn.");
  if (typeof action.type !== "string" || !Object.hasOwn(phaseFor, action.type))
    return fail("not-allowed", "Unknown action.");
  if (phaseFor[action.type] !== state.phase.kind)
    return fail("wrong-phase", "You cannot do that now.");
  const check = checks[action.type] as Check<ActionType>;
  return check(state, player, action);
}
