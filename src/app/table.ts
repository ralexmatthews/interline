import { decide, newMemories, type BotMemory } from "../bots/decide.ts";
import type { BotStyle } from "../bots/styles.ts";
import {
  applyAction,
  checkAction,
  createGame,
  nightsAt,
  type Action,
  type GameEvent,
  type GameState,
  type Night,
  type PlayerSetup,
} from "../engine/index.ts";
import { autoNight, stepsToday, withoutBuy, type Plan } from "./plan.ts";
import type { LogEntry } from "./save.ts";

/** Older entries are dropped, so saves stay small. */
const LOG_LIMIT = 400;

/** How long each move stays on screen before the next, in ms. */
const GO_PAUSE = 120;
/** Before auto drive sets off, so there is time to stop it. */
const AUTO_PAUSE = 900;
const BOT_DRIVE_PAUSE = 70;
const BOT_PAUSE = 480;

/**
 * A game and what every seat is up to. This device keeps one for a game played
 * here, and the server one for each online game.
 */
export type Table = {
  game: GameState;
  bots: BotMemory[];
  /** The route each person has drawn, by seat. */
  plans: Plan[];
  /** Whose turns drive their route and end the day by themselves, by seat. */
  auto: boolean[];
  /** The truck is following its route. */
  going: boolean;
  /** Sets how long to wait before the next automatic action. */
  lastAction: Action["type"] | null;
  log: LogEntry[];
};

/** `table` has the same game as before if nothing was allowed to happen.
 * `notice` is for the person playing: why something did not. */
export type Played = {
  table: Table;
  events: GameEvent[];
  notice: string | null;
};

export const newTable = (seed: number, players: PlayerSetup[]): Table => ({
  game: createGame({ seed, players }),
  bots: newMemories(players.length),
  plans: players.map(() => []),
  auto: players.map(() => false),
  going: false,
  lastAction: null,
  log: [],
});

/** Online, a phone sees every other player as a bot, so this is true whenever
 * nobody on this device can play. */
export function isBotTurn(game: GameState): boolean {
  return (
    game.phase.kind !== "gameOver" && game.players[game.current]!.bot !== null
  );
}

/** The route shrinks as the truck drives it. Any other drive ends it. */
function planAfter(plan: Plan, action: Action): Plan {
  if (action.type !== "drive" || plan.length === 0) return plan;
  return plan[0]!.spot === action.to ? plan.slice(1) : [];
}

/** Whether the truck goes on by itself. A turn that has just begun sets off if
 * auto drive should play it. */
function goesOn(before: Table, after: GameState, action: Action): boolean {
  const { game, going, auto, plans } = before;
  const { current, phase } = after;
  if (action.type === "endDay")
    return (
      phase.kind === "turn" &&
      !isBotTurn(after) &&
      auto[current]! &&
      plans[current]!.length > 0
    );
  // There may be a new job to take before going on.
  const { delivered } = game.players[game.current]!;
  return going && after.players[game.current]!.delivered === delivered;
}

export function play(table: Table, action: Action): Played {
  const { game, log, plans } = table;
  const { state, events, error } = applyAction(game, action);
  if (error)
    return {
      table: { ...table, going: false },
      events: [],
      notice: error.message,
    };
  let id = (log.at(-1)?.id ?? -1) + 1;
  const entries = events.map((event) => ({ id: id++, day: game.day, event }));
  const after: Table = {
    ...table,
    game: state,
    plans: plans.map((plan, seat) => {
      const now = seat === game.current ? planAfter(plan, action) : plan;
      return action.type === "buyHighway"
        ? withoutBuy(now, action.highway)
        : now;
    }),
    going: goesOn(table, state, action),
    lastAction: action.type,
    log: [...log, ...entries].slice(-LOG_LIMIT),
  };
  return { table: after, events, notice: null };
}

/** Sets a truck off along its route, up to today's stop. */
export function startGo(table: Table): Table {
  const { game, plans, going } = table;
  if (isBotTurn(game) || going) return table;
  if (stepsToday(game, plans[game.current]!) === 0) return table;
  return { ...table, going: true, lastAction: null };
}

/** The night auto drive takes where the truck is. Null when it is off, the
 * route is done, or the player has to choose whom to pay. */
function nightToTake({ game, auto, plans }: Table): Night | null {
  const { current, phase, players } = game;
  if (!auto[current] || plans[current]!.length === 0) return null;
  if (phase.kind !== "turn") return null;
  const { id, at } = players[current]!;
  return autoNight(nightsAt(game, id, at!));
}

/** Drives the next dot of the route. At today's stop it also buys what was
 * planned there, and sleeps if auto drive should. */
function goStep(table: Table): Played {
  const { game, plans } = table;
  const player = game.players[game.current]!.id;
  const plan = plans[game.current]!;
  const steps = stepsToday(game, plan);
  if (steps === 0)
    return { table: { ...table, going: false }, events: [], notice: null };
  const { spot, buy } = plan[0]!;
  const driven = play(table, { type: "drive", player, to: spot });
  if (steps > 1 || driven.notice !== null) return driven;

  let now = driven.table;
  const events = [...driven.events];
  const then = (action: Action): void => {
    const played = play(now, action);
    now = played.table;
    events.push(...played.events);
  };
  let notice: string | null = null;
  if (buy) {
    const action: Action = { type: "buyHighway", player, highway: buy };
    notice = checkAction(now.game, action)?.message ?? null;
    if (notice === null) then(action);
  }
  if (!now.going) return { table: now, events, notice };
  // Today's driving is done. Auto drive sleeps if there is more to go.
  const night = nightToTake(now);
  if (!night) return { table: { ...now, going: false }, events, notice };
  then({ type: "endDay", player, highway: night.highway });
  return { table: now, events, notice: null };
}

function botStep(table: Table): Played {
  const { game, bots } = table;
  const { action, memory } = decide(game, bots[game.current]!);
  return play({ ...table, bots: bots.with(game.current, memory) }, action);
}

/** How long until the next step nobody has to press anything for, in ms. Null
 * when it is up to a person. */
export function pauseBefore(table: Table): number | null {
  const { game, going, lastAction } = table;
  if (going) return lastAction === "endDay" ? AUTO_PAUSE : GO_PAUSE;
  if (!isBotTurn(game)) return null;
  return lastAction === "drive" ? BOT_DRIVE_PAUSE : BOT_PAUSE;
}

/** Takes that step: a truck on its way, or a bot. */
export function autoStep(table: Table): Played {
  if (table.going) return goStep(table);
  if (isBotTurn(table.game)) return botStep(table);
  return { table, events: [], notice: null };
}

/** Lets a bot play a seat, or gives it back to its person with null. */
export function withBot(
  table: Table,
  seat: number,
  bot: BotStyle | null,
): Table {
  const { game, bots, going } = table;
  const player = { ...game.players[seat]!, bot };
  return {
    ...table,
    game: { ...game, players: game.players.with(seat, player) },
    // What a bot had in mind for this seat is long out of date.
    bots: bots.with(seat, newMemories(1)[0]!),
    going: seat === game.current ? false : going,
  };
}
