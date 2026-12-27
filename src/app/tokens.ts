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
  { kind: "spot"; spot: SpotId } | { kind: "highway"; highway: HighwayId };

/** Something to press on the board, next to the spot `at`. `why` is the
 * engine's reason against it. */
export type Token = { at: SpotId } & (
  | { kind: "start"; action: Action }
  | { kind: "pickUp"; job: Job; dots: number; action: Action }
  | { kind: "startRun"; to: CityId; action: Action }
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

/** What can be done where the truck stands. Shown once that place is tapped,
 * so it is not in the way of the map. */
function atTruck(game: GameState): Token[] {
  const { id: player, at, job } = game.players[game.current]!;
  const allowed = (action: Action) => checkAction(game, action) === null;
  const tokens: Token[] = [];
  const pickUp: Action = { type: "pickUp", player };
  if (!job && allowed(pickUp)) {
    const offer = game.jobs[at!]!;
    const dots = distance(at!, offer.to);
    tokens.push({ kind: "pickUp", at: at!, job: offer, dots, action: pickUp });
  }
  const startRun: Action = { type: "startRun", player };
  if (allowed(startRun)) {
    const to = RUN_ENDS.find((city) => city !== at)!;
    tokens.push({ kind: "startRun", at: at!, to, action: startRun });
  }
  return tokens;
}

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
      const tokens: Token[] = [];
      const buying = !game.phase.bought && mayBuyBy(game, plan);
      if (selection?.kind === "spot") {
        if (selection.spot === player.at) {
          tokens.push(...atTruck(game));
          if (buying)
            for (const highway of unsoldAt(game, player.at).slice(0, MAX_BUYS))
              tokens.push(buyToken(game, highway));
        }
        tokens.push(...atSpot(game, plan, selection.spot));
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
