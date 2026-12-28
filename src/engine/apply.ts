import { checkAction } from "./check.ts";
import { allSold, ownerOf, RUN_ENDS } from "./highways.ts";
import { highwayPrice, rangeWith, upgradePrice } from "./rules.ts";
import { winnersOf } from "./scoring.ts";
import { dealJobs, drawJob } from "./setup.ts";
import type {
  Action,
  ApplyResult,
  GameEvent,
  GameState,
  Phase,
  Player,
} from "./types.ts";

type ActionType = Action["type"];
type Turn = Extract<Phase, { kind: "turn" }>;
/** Changes `draft`, which has already passed the check. */
type Apply<T extends ActionType> = (
  draft: GameState,
  action: Extract<Action, { type: T }>,
  player: Player,
) => GameEvent[];

/** Deep enough for everything below. Much faster than `structuredClone`. */
const copy = (state: GameState): GameState => ({
  ...state,
  players: state.players.map((player) => ({
    ...player,
    upgrades: [...player.upgrades],
    ledger: { ...player.ledger },
  })),
  phase: { ...state.phase },
  owners: { ...state.owners },
  jobs: { ...state.jobs },
});

/** Whose turn is next, and if that begins another round. */
function nextSeat({ current, first = 0, players }: GameState) {
  const seat = (current + 1) % players.length;
  return { seat, newRound: seat === first };
}

function startTurn(draft: GameState, index: number): GameEvent[] {
  const player = draft.players[index]!;
  draft.current = index;
  const left = rangeWith(draft.rules, player.upgrades);
  draft.phase = { kind: "turn", left, bought: false };
  return [{ kind: "day", player: player.id, day: draft.day }];
}

const chooseStart: Apply<"chooseStart"> = (draft, { city }, player) => {
  player.at = city;
  const started: GameEvent = { kind: "started", player: player.id, city };
  const { seat, newRound } = nextSeat(draft);
  if (!newRound) {
    draft.current = seat;
    return [started];
  }
  dealJobs(draft);
  draft.day = 1;
  return [started, ...startTurn(draft, seat)];
};

const drive: Apply<"drive"> = (draft, { to }, player) => {
  const turn = draft.phase as Turn;
  const { rules } = draft;
  player.at = to;
  turn.left--;
  const { job } = player;
  if (job?.to === to) {
    player.cash += job.pay;
    player.ledger.jobs += job.pay;
    player.delivered++;
    player.job = null;
    return [{ kind: "delivered", player: player.id, job }];
  }
  if (player.runTo === to) {
    player.runTo = null;
    if (draft.finishedBy) return [];
    const prize = rules.cannonballPrize;
    player.cash += prize;
    player.ledger.prize += prize;
    draft.finishedBy = player.id;
    return [{ kind: "runFinished", player: player.id, prize }];
  }
  return [];
};

const pickUp: Apply<"pickUp"> = (draft, _action, player) => {
  const city = player.at!;
  const job = draft.jobs[city]!;
  player.job = job;
  [draft.jobs[city], draft.rng] = drawJob(draft.rules, city, draft.rng);
  return [{ kind: "pickedUp", player: player.id, job }];
};

/** Buying means stopping for the night. */
function stopHere(draft: GameState): void {
  const turn = draft.phase as Turn;
  turn.bought = true;
  turn.left = 0;
}

const buyHighway: Apply<"buyHighway"> = (draft, { highway }, player) => {
  const price = highwayPrice(draft.rules, highway);
  player.cash -= price;
  player.ledger.highways += price;
  draft.owners[highway] = player.id;
  stopHere(draft);
  return [
    { kind: "boughtHighway", player: player.id, highway, price },
    ...(allSold(draft) ? [{ kind: "soldOut" } as const] : []),
  ];
};

const buyUpgrade: Apply<"buyUpgrade"> = (draft, { upgrade }, player) => {
  const price = upgradePrice(draft.rules, upgrade);
  player.cash -= price;
  player.ledger.upgrades += price;
  player.upgrades.push(upgrade);
  stopHere(draft);
  return [{ kind: "boughtUpgrade", player: player.id, upgrade, price }];
};

const startRun: Apply<"startRun"> = (_draft, _action, player) => {
  const to = RUN_ENDS.find((city) => city !== player.at)!;
  player.runTo = to;
  return [{ kind: "runStarted", player: player.id, to }];
};

const endDay: Apply<"endDay"> = (draft, { highway }, player) => {
  const to = ownerOf(draft, highway);
  const paid =
    to === player.id ? 0 : Math.min(player.cash, draft.rules.nightPrice);
  player.cash -= paid;
  player.ledger.nightsPaid += paid;
  const owner = draft.players.find(({ id }) => id === to);
  if (owner) {
    owner.cash += paid;
    owner.ledger.nightsReceived += paid;
  }
  const night: GameEvent = {
    kind: "night",
    player: player.id,
    highway,
    to,
    paid,
  };
  const { seat, newRound } = nextSeat(draft);
  if (newRound) {
    if (draft.finishedBy) {
      const winners = winnersOf(draft);
      draft.phase = { kind: "gameOver", winners };
      return [night, { kind: "gameOver", winners }];
    }
    draft.day++;
  }
  return [night, ...startTurn(draft, seat)];
};

const appliers: { [T in ActionType]: Apply<T> } = {
  chooseStart,
  drive,
  pickUp,
  buyHighway,
  buyUpgrade,
  startRun,
  endDay,
};

export function applyAction(state: GameState, action: Action): ApplyResult {
  const error = checkAction(state, action);
  if (error) return { error };
  const draft = copy(state);
  const apply = appliers[action.type] as Apply<ActionType>;
  const events = apply(draft, action, draft.players[draft.current]!);
  return { state: draft, events };
}
