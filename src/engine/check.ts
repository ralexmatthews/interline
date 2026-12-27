import { HIGHWAYS, isCity, spotAt } from "../data/highwayMap.ts";
import { allSold, nightsAt, ownerOf, RUN_ENDS } from "./highways.ts";
import { highwayPrice, mayBuy, upgradePrice, UPGRADES } from "./rules.ts";
import type {
  Action,
  ErrorCode,
  GameError,
  GameState,
  Phase,
  Player,
} from "./types.ts";

type ActionType = Action["type"];
type Turn = Extract<Phase, { kind: "turn" }>;
type Check<T extends ActionType> = (
  state: GameState,
  player: Player,
  action: Extract<Action, { type: T }>,
) => GameError | null;

const fail = (code: ErrorCode, message: string): GameError => ({
  code,
  message,
});
const dollars = (amount: number) => `$${amount.toLocaleString("en-US")}`;

const chooseStart: Check<"chooseStart"> = (_state, _player, { city }) =>
  isCity(city) ? null : fail("invalid-target", "Pick a city to start in.");

const drive: Check<"drive"> = (state, player, { to }) => {
  if (!spotAt(player.at!).next.includes(to))
    return fail("invalid-target", "That is not the next stop on any road.");
  if ((state.phase as Turn).left <= 0)
    return fail("not-allowed", "You have driven as far as you can today.");
  return null;
};

const pickUp: Check<"pickUp"> = (_state, player) => {
  if (!isCity(player.at!)) return fail("not-allowed", "Only cities have jobs.");
  if (player.job)
    return fail("not-allowed", "You already have a job on board.");
  if (player.runTo)
    return fail("not-allowed", "You cannot take a job on a cannonball run.");
  return null;
};

/** Why this player can buy nothing at all right now. */
function noBuying(state: GameState, player: Player): GameError | null {
  if ((state.phase as Turn).bought)
    return fail("not-allowed", "You can buy one thing a night.");
  if (!mayBuy(state.rules, player.delivered))
    return fail("not-allowed", "Deliver your first job before you buy.");
  return null;
}

const buyHighway: Check<"buyHighway"> = (state, player, { highway }) => {
  if (!HIGHWAYS.has(highway))
    return fail("invalid-target", "There is no such highway.");
  if (ownerOf(state, highway) !== null)
    return fail("invalid-target", "That highway is already sold.");
  const never = noBuying(state, player);
  if (never) return never;
  if (!spotAt(player.at!).highways.includes(highway))
    return fail("not-allowed", `Stop on ${highway} to buy it.`);
  const price = highwayPrice(state.rules, highway);
  if (player.cash < price)
    return fail("cannot-afford", `You need ${dollars(price)}.`);
  return null;
};

const buyUpgrade: Check<"buyUpgrade"> = (state, player, { upgrade }) => {
  if (!UPGRADES.includes(upgrade))
    return fail("invalid-target", "There is no such upgrade.");
  if (player.upgrades.includes(upgrade))
    return fail("not-allowed", "Your truck already has that.");
  const never = noBuying(state, player);
  if (never) return never;
  if (!isCity(player.at!))
    return fail("not-allowed", "Stop in a city to buy this.");
  const price = upgradePrice(state.rules, upgrade);
  if (player.cash < price)
    return fail("cannot-afford", `You need ${dollars(price)}.`);
  return null;
};

const startRun: Check<"startRun"> = (state, player) => {
  if (!allSold(state))
    return fail("not-allowed", "Every highway must be sold first.");
  if (state.finishedBy)
    return fail("not-allowed", "Someone has already finished a run.");
  if (player.runTo) return fail("not-allowed", "You are already on a run.");
  if (!RUN_ENDS.includes(player.at!))
    return fail("not-allowed", `A run starts in ${RUN_ENDS.join(" or ")}.`);
  if (player.job) return fail("not-allowed", "Deliver your job first.");
  return null;
};

const endDay: Check<"endDay"> = (state, player, { highway }) => {
  const { highways } = spotAt(player.at!);
  if (!highways.includes(highway))
    return fail("invalid-target", "You are not on that highway.");
  const nights = nightsAt(state, player.id, player.at!);
  const to = ownerOf(state, highway);
  if (!nights.some((night) => night.to === to))
    return fail("not-allowed", "You can sleep here for free.");
  return null;
};

const phaseFor: Record<ActionType, Phase["kind"]> = {
  chooseStart: "chooseStart",
  drive: "turn",
  pickUp: "turn",
  buyHighway: "turn",
  buyUpgrade: "turn",
  startRun: "turn",
  endDay: "turn",
};

const checks: { [T in ActionType]: Check<T> } = {
  chooseStart,
  drive,
  pickUp,
  buyHighway,
  buyUpgrade,
  startRun,
  endDay,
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
