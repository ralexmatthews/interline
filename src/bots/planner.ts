import { CARGOS, type CityId } from "../data/railMap.ts";
import { boardOf, loadsLeft, payFor, type GameState } from "../engine/index.ts";
import { homeRegions, ownCargo } from "./regions.ts";
import {
  cityPositions,
  routeFinder,
  routeTo,
  turnsLeft,
  type Route,
  type RouteMode,
} from "./routes.ts";
import { STYLES, type BotStyle } from "./styles.ts";

/** Tried in order until one gives a plan. */
const MODES: RouteMode[] = ["normal", "noBuild", "desperate"];
/** A desperate bot accepts plans that lose up to this much per space. */
const DESPERATE_SCORE = -80;
/** Added to a plan's time, so tiny trips do not always win. */
const EXTRA_TIME = 1.5;
/** Favors the last target, so trains do not dither. */
const KEEP_TARGET = 1.3;
/** Share of a one-load order's pay that each load aboard counts for. */
const LOAD_WORTH = 0.35;
/** Load stops, and delivery stops, tried from each city. */
const NEAREST_STOPS = 12;
/** Plans kept after each stop. */
const BEAM_WIDTH = 24;
const MAX_STOPS = 7;

export type Plan = {
  target: CityId;
  /** What to do there. */
  act: "load" | "deliver";
  route: Route;
};

/** Cities go by position, cargos by their place in `CARGOS`. */
type Stop = { city: number; act: Plan["act"] };
/** `value` is what the bot thinks the pay is worth. */
type Sale = { cargo: number; loads: number; pay: number; value: number };
/** Where one more stop would leave a plan. */
type Step = {
  from: Progress;
  stop: Stop;
  /** 0 is this turn. */
  turn: number;
  /** In spaces from now. */
  time: number;
  cost: number;
  cash: number;
  earned: number;
  score: number;
};
/** A plan so far. */
type Progress = Pick<Step, "turn" | "time" | "cost" | "cash" | "earned"> & {
  at: number;
  /** By cargo. */
  aboard: number[];
  /** Cities whose order is filled. */
  filled: number[];
  /** The city of each load taken in `turn`. */
  taken: number[];
  first: Stop | null;
};

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

/** The `count` steps with the highest scores, ties in the order given. */
function highest(steps: Step[], count: number): Step[] {
  const kept: Step[] = [];
  for (const step of steps) {
    if (kept.length === count && step.score <= kept[count - 1]!.score) continue;
    let place = kept.length;
    while (place > 0 && kept[place - 1]!.score < step.score) place--;
    kept.splice(place, 0, step);
    if (kept.length > count) kept.pop();
  }
  return kept;
}

/**
 * Plans for the current player's train, which must be in a city.
 * `otherTarget` is where the player's other train is heading.
 */
export function planTrain(
  state: GameState,
  train: number,
  style: BotStyle,
  lastTarget: CityId | null,
  otherTarget: CityId | null = null,
): Plan | null {
  const search = searchFor(state, train, style, lastTarget, otherTarget);
  for (const mode of MODES) {
    const plan = search(mode);
    if (plan) return plan;
  }
  return null;
}

/** What each city's order would bring, by position. */
function salesFor(state: GameState, slots: number, style: BotStyle) {
  const { id: player } = state.players[state.current]!;
  const traits = STYLES[style];
  const home = homeRegions(state, player);
  const own = ownCargo(state, player);
  const pays = new Map<string, number>();
  return [...boardOf(state).cities.values()].map(
    ({ id, region }): Sale | null => {
      const order = state.orders[id]!;
      const { cargo, loads } = order;
      if (loads > slots) return null;
      const key = `${cargo} ${loads}`;
      const pay = pays.get(key) ?? payFor(state, player, order);
      pays.set(key, pay);
      let value = pay;
      if (loads > 1) value *= traits.bigOrders;
      if (!home.includes(region)) value *= traits.awayPay;
      if (cargo === own) value *= traits.ownCargo;
      return { cargo: CARGOS.indexOf(cargo), loads, pay, value };
    },
  );
}

/** A beam search over the train's next stops, for one mode at a time. */
function searchFor(
  state: GameState,
  trainIndex: number,
  style: BotStyle,
  lastTarget: CityId | null,
  otherTarget: CityId | null,
): (mode: RouteMode) => Plan | null {
  const { rules, phase } = state;
  const player = state.players[state.current]!;
  const train = player.trains[trainIndex]!;
  if (train.position.at !== "city")
    throw new Error("Only a train in a city can be planned for");
  const { city } = train.position;
  const { slots, speed, movesLeft } = train;
  const cities = [...boardOf(state).cities.values()];
  const positions = cityPositions(boardOf(state));
  const keep = lastTarget === null ? -1 : positions.get(lastTarget)!;
  // A load where the train already stands costs the other train nothing.
  const avoid =
    otherTarget === null || otherTarget === city
      ? -1
      : positions.get(otherTarget)!;

  const turns = turnsLeft(state);
  const endOf = (turn: number) => movesLeft + turn * speed;
  const turnAt = (time: number) =>
    Math.max(0, Math.ceil((time - movesLeft) / speed));

  const makes = cities.map((c) => CARGOS.indexOf(c.makes));
  const sales = salesFor(state, slots, style);
  const takenNow = phase.kind === "turn" ? phase.taken : {};
  const limits = new Map<string, number>();
  /** Loads a city gives each turn: the same for all but a region's capital. */
  const limitAt = (at: number): number => {
    const { id, region, isCapital } = cities[at]!;
    const key = isCapital ? id : region;
    const limit = limits.get(key) ?? loadsLeft(state, id) + (takenNow[id] ?? 0);
    limits.set(key, limit);
    return limit;
  };

  const start: Progress = {
    at: positions.get(city)!,
    turn: 0,
    time: 0,
    cost: 0,
    cash: player.cash,
    earned: 0,
    aboard: CARGOS.map((c) => train.cargo.filter((held) => held === c).length),
    filled: [],
    taken: Object.entries(takenNow).flatMap(([id, loads]) =>
      Array<number>(loads).fill(positions.get(id)!),
    ),
    first: null,
  };

  return (mode) => {
    const routesAt = routeFinder(state, player.id, style, mode);
    const nearest: number[][] = [];
    /** Reachable cities, nearest first, ties in board order. */
    const nearestTo = (at: number): number[] => {
      const { time } = routesAt(at);
      return (nearest[at] ??= cities
        .map((_, i) => i)
        .filter((i) => time[i] !== Infinity)
        .toSorted((a, b) => time[a]! - time[b]!));
    };

    /** Loads wanted of each cargo by the orders a plan could fill. */
    const demand = CARGOS.map(() => 0);
    const reach = routesAt(start.at).time;
    sales.forEach((sale, i) => {
      if (sale && reach[i]! <= endOf(turns - 1))
        demand[sale.cargo]! += sale.loads;
    });
    const isWanted = ({ aboard, filled }: Progress, cargo: number): boolean => {
      let wanted = demand[cargo]!;
      for (const i of filled)
        if (sales[i]!.cargo === cargo) wanted -= sales[i]!.loads;
      return wanted > aboard[cargo]!;
    };

    /** Null without the time or the cash. */
    const tryStop = (
      from: Progress,
      stop: Stop,
      loadsAboard: number,
    ): Step | null => {
      const { city: to, act } = stop;
      const routes = routesAt(from.at);
      let time = from.time + routes.time[to]!;
      let cash = from.cash - routes.cash[to]!;
      if (time > endOf(turns - 1) || cash < 0) return null;
      const cost = from.cost + routes.value[to]!;
      let turn = Math.max(from.turn, turnAt(time));
      let { earned } = from;
      let loads = loadsAboard;
      if (act === "deliver") {
        const sale = sales[to]!;
        cash += sale.pay;
        earned += sale.value;
        loads -= sale.loads;
      } else {
        const limit = limitAt(to);
        const taken =
          turn === from.turn ? from.taken.filter((at) => at === to).length : 0;
        if (limit <= 0) return null;
        if (taken >= limit) {
          if (turn + 1 >= turns) return null;
          time = endOf(turn);
          turn++;
        }
        loads++;
      }
      const worth = earned + loads * LOAD_WORTH * rules.orderPay1;
      let score = (worth - cost) / (time + EXTRA_TIME);
      if ((from.first ?? stop).city === keep) score *= KEEP_TARGET;
      return { from, stop, turn, time, cost, cash, earned, score };
    };

    const takeStep = (step: Step): Progress => {
      const { from, stop, turn, time, cost, cash, earned } = step;
      const { city: at, act } = stop;
      const sells = act === "deliver";
      const cargo = sells ? sales[at]!.cargo : makes[at]!;
      const change = sells ? -sales[at]!.loads : 1;
      const taken = turn === from.turn ? from.taken : [];
      return {
        at,
        turn,
        time,
        cost,
        cash,
        earned,
        aboard: from.aboard.with(cargo, from.aboard[cargo]! + change),
        filled: sells ? [...from.filled, at] : from.filled,
        taken: sells ? taken : [...taken, at],
        first: from.first ?? stop,
      };
    };

    /** The nearest stops worth making next. */
    const stepsFrom = (from: Progress): Step[] => {
      const steps: Step[] = [];
      const loadsAboard = sum(from.aboard);
      const wanted = CARGOS.map(
        (_, cargo) => loadsAboard < slots && isWanted(from, cargo),
      );
      const canSell = (at: number): boolean => {
        const sale = sales[at];
        return (
          sale != null &&
          from.aboard[sale.cargo]! >= sale.loads &&
          !from.filled.includes(at)
        );
      };
      const canLoad = (at: number) => wanted[makes[at]!]! && at !== avoid;
      const left = { deliver: NEAREST_STOPS, load: NEAREST_STOPS };
      const consider = (at: number, act: Stop["act"]): void => {
        if (left[act] === 0) return;
        const step = tryStop(from, { city: at, act }, loadsAboard);
        if (!step) return;
        left[act]--;
        steps.push(step);
      };
      for (const at of nearestTo(from.at)) {
        if (canSell(at)) consider(at, "deliver");
        if (canLoad(at)) consider(at, "load");
      }
      return steps;
    };

    let bestScore = mode === "desperate" ? DESPERATE_SCORE : 0;
    let best: Stop | null = null;
    let beam = [start];
    for (let stops = 0; stops < MAX_STOPS && beam.length > 0; stops++) {
      const steps = beam.flatMap(stepsFrom);
      for (const { from, stop, score } of steps) {
        const sells = stop.act === "deliver" || from.filled.length > 0;
        if (!sells || score <= bestScore) continue;
        bestScore = score;
        best = from.first ?? stop;
      }
      beam = highest(steps, BEAM_WIDTH).map(takeStep);
    }

    if (!best) return null;
    const { city: target, act } = best;
    return {
      target: cities[target]!.id,
      act,
      route: routeTo(routesAt(start.at), target),
    };
  };
}
