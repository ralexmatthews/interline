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
  waysBetween,
  type Action,
  type GameState,
  type Job,
  type Night,
} from "../engine/index.ts";
import { endOf, type Plan } from "./plan.ts";
import { middleOf } from "./view.ts";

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

function buyToken(game: GameState, highway: HighwayId, at: SpotId): Token {
  const player = game.players[game.current]!.id;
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
    tokens.push({ kind: "sleep", at, index, planned, nights });
    if (index < plan.length - 1) tokens.push({ kind: "cut", at, index });
  } else
    for (const { highways, path } of waysBetween(endOf(game, plan), at))
      tokens.push({ kind: "way", at, highways, path });
  if (game.phase.kind === "turn" && game.phase.buys > 0)
    tokens.push(
      ...spotAt(at)
        .highways.filter((id) => ownerOf(game, id) === null)
        .slice(0, MAX_BUYS)
        .map((highway) => buyToken(game, highway, at)),
    );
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
      if (selection?.kind === "spot") {
        if (selection.spot === player.at) tokens.push(...atTruck(game));
        tokens.push(...atSpot(game, plan, selection.spot));
      }
      if (
        selection?.kind === "highway" &&
        game.phase.buys > 0 &&
        ownerOf(game, selection.highway) === null
      ) {
        const { highway } = selection;
        tokens.push(buyToken(game, highway, middleOf(highway)));
      }
      return tokens;
    }
  }
}
