import {
  distance,
  isCity,
  spotAt,
  type CityId,
  type HighwayId,
  type SpotId,
} from "../data/highwayMap.ts";
import {
  checkAction,
  highwayPrice,
  nightsAt,
  ownerOf,
  RUN_ENDS,
  UPGRADES,
  waysBetween,
  type Action,
  type GameState,
  type Job,
  type Night,
} from "../engine/index.ts";
import { endOf, mayBuyBy, type Plan } from "./plan.ts";

export type Selection =
  | { kind: "spot"; spot: SpotId }
  | { kind: "highway"; highway: HighwayId }
  /** Both ends of a job: the one here, before taking it, or the one that was
   * just taken. */
  | { kind: "trip"; from: CityId; to: CityId };

/** The job where the truck stands. */
export type JobHere = { job: Job; dots: number; action: Action };

/** Something to press on the board, next to the spot `at`. `why` is the
 * engine's reason against it. */
export type Token = { at: SpotId } & (
  | { kind: "start"; action: Action }
  | ({ kind: "pickUp" } & JobHere)
  | { kind: "startRun"; to: CityId; action: Action }
  /** Drives there along one highway. */
  | {
      kind: "go";
      highways: HighwayId[];
      path: SpotId[];
      /** How many of its dots are for today. */
      today: number;
      /** There is a planned route, which this one would replace. */
      replaces: boolean;
    }
  /** Adds one highway to the end of the route. */
  | { kind: "way"; highways: HighwayId[]; path: SpotId[] }
  /** Plans a night at this place on the route, or takes it back. */
  | { kind: "sleep"; index: number; planned: boolean; nights: Night[] }
  /** Plans to stop at this place on the route and buy, or takes it back. */
  | {
      kind: "planBuy";
      index: number;
      highway: HighwayId;
      price: number;
      planned: boolean;
    }
  /** Ends the route here. */
  | { kind: "cut"; index: number }
  | {
      kind: "buy";
      highway: HighwayId;
      price: number;
      action: Action;
      why: string | null;
    }
);

/** The most buy buttons to put on one spot. */
const MAX_BUYS = 3;

const unsoldAt = (game: GameState, at: SpotId): HighwayId[] =>
  spotAt(at).highways.filter((id) => ownerOf(game, id) === null);

/** Buys a highway the truck is on. */
function buyToken(game: GameState, highway: HighwayId): Token {
  const { id: player, at: spot } = game.players[game.current]!;
  const at = spot!;
  const action: Action = { type: "buyHighway", player, highway };
  return {
    kind: "buy",
    at,
    highway,
    price: highwayPrice(game.rules, highway),
    action,
    why: checkAction(game, action)?.message ?? null,
  };
}

/** What the player can buy and pay for where their truck stands. */
export function buysHere(game: GameState): Action[] {
  const { id: player, at } = game.players[game.current]!;
  if (game.phase.kind !== "turn") return [];
  return [
    ...unsoldAt(game, at!).map((highway): Action => ({
      type: "buyHighway",
      player,
      highway,
    })),
    ...UPGRADES.map((upgrade): Action => ({
      type: "buyUpgrade",
      player,
      upgrade,
    })),
  ].filter((action) => checkAction(game, action) === null);
}

/** The job the player could take right now. */
export function jobHere(game: GameState): JobHere | null {
  const { id: player, at, job } = game.players[game.current]!;
  const action: Action = { type: "pickUp", player };
  if (job || checkAction(game, action) !== null) return null;
  const offer = game.jobs[at!]!;
  return { job: offer, dots: distance(at!, offer.to), action };
}

/** What can be done where the truck stands. Shown once that place is tapped,
 * so it is not in the way of the map. */
function atTruck(game: GameState): Token[] {
  const { id: player, at } = game.players[game.current]!;
  const tokens: Token[] = [];
  const offer = jobHere(game);
  if (offer) tokens.push({ kind: "pickUp", at: at!, ...offer });
  const startRun: Action = { type: "startRun", player };
  if (checkAction(game, startRun) === null) {
    const to = RUN_ENDS.find((city) => city !== at)!;
    tokens.push({ kind: "startRun", at: at!, to, action: startRun });
  }
  return tokens;
}

/** The ways to drive to a place right now. */
function goTo(game: GameState, plan: Plan, at: SpotId): Token[] {
  const left = game.phase.kind === "turn" ? game.phase.left : 0;
  if (left === 0) return [];
  const replaces = plan.length > 0;
  return waysBetween(endOf(game, []), at).map(({ highways, path }) => {
    const today = Math.min(left, path.length);
    return { kind: "go", at, highways, path, today, replaces };
  });
}

/** What a tap on a place adds to the route. Null when nothing can be added, or
 * when there is more than one way, as that is a choice for the player. */
export function legTo(
  game: GameState,
  plan: Plan,
  at: SpotId,
): SpotId[] | null {
  if (plan.some(({ spot }) => spot === at)) return null;
  const ways = waysBetween(endOf(game, plan), at);
  return ways.length === 1 ? ways[0]!.path : null;
}

/** For a place while planning. */
function atSpot(game: GameState, plan: Plan, at: SpotId): Token[] {
  const { id: player } = game.players[game.current]!;
  const index = plan.findLastIndex(({ spot }) => spot === at);
  const tokens: Token[] = [];
  if (index >= 0) {
    const nights = nightsAt(game, player, at);
    const planned = plan[index]!.sleep === true;
    const { buy } = plan[index]!;
    if (!buy) tokens.push({ kind: "sleep", at, index, planned, nights });
    const open = mayBuyBy(game, plan, index) ? unsoldAt(game, at) : [];
    const offers = buy ? [buy] : open.slice(0, MAX_BUYS);
    for (const highway of offers) {
      const price = highwayPrice(game.rules, highway);
      const here = { at, index, highway, price, planned: buy === highway };
      tokens.push({ kind: "planBuy", ...here });
    }
    if (index < plan.length - 1) tokens.push({ kind: "cut", at, index });
  } else
    for (const { highways, path } of waysBetween(endOf(game, plan), at))
      tokens.push({ kind: "way", at, highways, path });
  return tokens;
}

/** Everything the current player can press on the board. */
export function tokensFor(
  game: GameState,
  selection: Selection | null,
  plan: Plan,
  /** Taps are for the route, not the truck. */
  planning = false,
): Token[] {
  const player = game.players[game.current]!;
  if (player.bot !== null) return [];
  switch (game.phase.kind) {
    case "gameOver":
      return [];
    case "chooseStart": {
      if (selection?.kind !== "spot" || !isCity(selection.spot)) return [];
      const city = selection.spot;
      const action: Action = { type: "chooseStart", player: player.id, city };
      return [{ kind: "start", at: city, action }];
    }
    case "turn": {
      if (planning)
        return selection?.kind === "spot"
          ? atSpot(game, plan, selection.spot)
          : [];
      const tokens: Token[] = [];
      const buying = !game.phase.bought && mayBuyBy(game, plan);
      if (selection?.kind === "spot") {
        if (selection.spot === player.at) {
          tokens.push(...atTruck(game));
          if (buying)
            for (const highway of unsoldAt(game, player.at).slice(0, MAX_BUYS))
              tokens.push(buyToken(game, highway));
        }
        tokens.push(...goTo(game, plan, selection.spot));
      }
      if (
        selection?.kind === "highway" &&
        buying &&
        unsoldAt(game, player.at!).includes(selection.highway)
      )
        tokens.push(buyToken(game, selection.highway));
      return tokens;
    }
  }
}
