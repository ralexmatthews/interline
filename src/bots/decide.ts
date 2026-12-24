import type { Cargo, CityId } from "../data/railMap.ts";
import {
  boardOf,
  checkSeed,
  loadsLeft,
  nextInt,
  ownerOf,
  trackCost,
  upgradePrice,
  type Action,
  type GameState,
  type Player,
  type RngState,
  type Rules,
  type Train,
  type Upgrade,
} from "../engine/index.ts";
import { endingStop, extraBuild, givesAwayTheWin } from "./builds.ts";
import { pickHome, pickStarter } from "./opening.ts";
import { planTrain } from "./planner.ts";
import { routesFrom, turnsLeft } from "./routes.ts";
import { STYLES, type BotStyle } from "./styles.ts";

/** One player's. Only the opening uses `rng`. */
export type BotMemory = {
  rng: RngState;
  /** Where each train was heading. */
  targets: (CityId | null)[];
};

/** Cash kept back when buying an upgrade. */
const UPGRADE_RESERVE = 300;

type Purchase = {
  upgrade: Upgrade;
  /** Not worth it with fewer turns left than this. */
  turns: number;
  /** Which step of `speeds` the train must be on. */
  speedStep?: number;
};
/** After its style's first upgrade, a bot buys the first it can afford. */
const PURCHASES: Purchase[] = [
  { upgrade: "crew", turns: 8 },
  { upgrade: "train", turns: 7 },
  { upgrade: "speed", turns: 5, speedStep: 0 },
  { upgrade: "slot", turns: 6 },
  { upgrade: "speed", turns: 6, speedStep: 1 },
];

export function newMemory(seed: number): BotMemory {
  checkSeed(seed);
  return { rng: seed >>> 0, targets: [] };
}

/** Keeps the bots' random numbers apart from the game's. */
const BOT_STREAM = 0x5bd1e995;

/** One for each seat, from the game's seed. */
export function newMemories(seed: number, seats: number): BotMemory[] {
  let rng: RngState = (seed ^ BOT_STREAM) >>> 0;
  return Array.from({ length: seats }, () => {
    const [memorySeed, next] = nextInt(rng, 2 ** 32);
    rng = next;
    return newMemory(memorySeed);
  });
}

function styleOf({ bot }: Player): BotStyle {
  return bot !== null && Object.hasOwn(STYLES, bot)
    ? (bot as BotStyle)
    : "roamer";
}

function nextUpgrade(
  rules: Rules,
  player: Player,
  train: Train,
  style: BotStyle,
  turns: number,
): Upgrade | null {
  const step = rules.speeds.indexOf(train.speed);
  const inTime = PURCHASES.filter((purchase) => turns >= purchase.turns);
  const { firstUpgrade } = STYLES[style];
  // Waits for its first, even while it could afford another.
  const waiting =
    player.ledger.upgrades === 0 &&
    inTime.some(({ upgrade }) => upgrade === firstUpgrade);
  const purchase = inTime.find(({ upgrade, speedStep }) => {
    if (waiting && upgrade !== firstUpgrade) return false;
    if (speedStep !== undefined && speedStep !== step) return false;
    const price = upgradePrice(rules, player, train, upgrade);
    return price !== null && player.cash >= price + UPGRADE_RESERVE;
  });
  return purchase?.upgrade ?? null;
}

/** The first aboard of those the open orders want fewest loads of. */
function leastWanted({ orders }: GameState, aboard: Cargo[]): Cargo {
  const wanted = (cargo: Cargo) =>
    Object.values(orders).reduce(
      (n, order) => n + (order.cargo === cargo ? order.loads : 0),
      0,
    );
  return aboard.toSorted((a, b) => wanted(a) - wanted(b))[0]!;
}

/** Null when the train is done for now. Updates its entry in `targets`. */
function trainAction(
  state: GameState,
  index: number,
  style: BotStyle,
  targets: (CityId | null)[],
): Action | null {
  if (state.phase.kind !== "turn") return null;
  const { buildsLeft, upgraded } = state.phase;
  const { rules } = state;
  const board = boardOf(state);
  const player = state.players[state.current]!;
  const train = player.trains[index]!;
  const { position, movesLeft } = train;
  const move = (track: number): Action | null =>
    movesLeft > 0
      ? { type: "move", player: player.id, train: index, track }
      : null;
  if (position.at === "track") return move(position.track);

  if (!upgraded) {
    const turns = turnsLeft(state);
    const upgrade = nextUpgrade(rules, player, train, style, turns);
    if (upgrade)
      return { type: "upgrade", player: player.id, train: index, upgrade };
  }

  const stop = index === 0 ? endingStop(state, player.id) : null;
  if (stop) {
    targets[index] = null;
    if (stop.city === position.city) {
      const track = stop.tracks.find(
        (id) => trackCost(rules, board.tracks.get(id)!) <= player.cash,
      );
      return track !== undefined && buildsLeft > 0
        ? { type: "build", player: player.id, track }
        : null;
    }
    const routes = routesFrom(
      state,
      player.id,
      position.city,
      style,
      "noBuild",
    );
    const first = routes.get(stop.city)?.firstTrack ?? null;
    if (first !== null)
      return ownerOf(state, first) === player.id || player.cash >= rules.toll
        ? move(first)
        : null;
  }

  const otherTarget = targets.find((_, i) => i !== index) ?? null;
  const plan = planTrain(state, index, style, targets[index]!, otherTarget);
  if (!plan) {
    targets[index] = null;
    if (train.cargo.length < train.slots) return null;
    const cargo = leastWanted(state, train.cargo);
    return { type: "dump", player: player.id, train: index, cargo };
  }
  targets[index] = plan.target;
  if (plan.target === position.city) {
    // The plan is to wait for the next turn's load.
    if (plan.act === "load" && loadsLeft(state, position.city) === 0)
      return null;
    targets[index] = null;
    return { type: plan.act, player: player.id, train: index };
  }

  const track = plan.route.firstTrack;
  if (track === null || movesLeft <= 0) return null;
  const owner = ownerOf(state, track);
  if (owner === null) {
    const cost = trackCost(rules, board.tracks.get(track)!);
    const canBuild =
      buildsLeft > 0 &&
      player.cash >= cost &&
      !givesAwayTheWin(state, player.id, track);
    return canBuild ? { type: "build", player: player.id, track } : null;
  }
  if (owner !== player.id && player.cash < rules.toll) return null;
  return move(track);
}

function turnAction(
  state: GameState,
  style: BotStyle,
  targets: (CityId | null)[],
): Action {
  const player = state.players[state.current]!;
  for (const index of player.trains.keys()) {
    const action = trainAction(state, index, style, targets);
    if (action) return action;
  }
  if (state.phase.kind === "turn" && state.phase.buildsLeft > 0) {
    const track = extraBuild(state, player.id, style, targets);
    if (track !== null) return { type: "build", player: player.id, track };
  }
  return { type: "endTurn", player: player.id };
}

/** The current player's next action. Call again after applying it. */
export function decide(
  state: GameState,
  memory: BotMemory,
): { action: Action; memory: BotMemory } {
  const player = state.players[state.current]!;
  const style = styleOf(player);
  switch (state.phase.kind) {
    case "chooseHome": {
      const [city, rng] = pickHome(state, style, memory.rng);
      return {
        action: { type: "chooseHome", player: player.id, city },
        memory: { ...memory, rng },
      };
    }
    case "starterTrack": {
      const [track, rng] = pickStarter(state, memory.rng);
      return {
        action: { type: "placeStarter", player: player.id, track },
        memory: { ...memory, rng },
      };
    }
    case "turn": {
      const { cities } = boardOf(state);
      const targets = player.trains.map((_, i) => {
        const target = memory.targets[i];
        return target != null && cities.has(target) ? target : null;
      });
      const action = turnAction(state, style, targets);
      return { action, memory: { ...memory, targets } };
    }
    case "gameOver":
      throw new Error("The game is over");
  }
}
