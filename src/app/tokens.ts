import {
  otherEnd,
  type Cargo,
  type CityId,
  type TrackId,
} from "../data/railMap.ts";
import {
  allSettled,
  boardOf,
  checkAction,
  grantFor,
  loadsLeft,
  ownerOf,
  payFor,
  trackCost,
  upgradePrice,
  UPGRADES,
  type Action,
  type GameState,
  type Order,
  type RouteChoices,
  type TripRoute,
} from "../engine/index.ts";
import { nextMove, tripFor, type Selection, type Trip } from "./trip.ts";

/** Something to press on the board. `why` is the engine's reason against it. */
export type Token =
  | {
      kind: "arrow";
      to: CityId;
      track: TrackId;
      toll: number;
      action: Action;
      why: string | null;
    }
  /** `left` is how many loads the city still has for the player. */
  | {
      kind: "load";
      cargo: Cargo;
      left: number;
      action: Action;
      why: string | null;
    }
  | {
      kind: "deliver";
      order: Order;
      pay: number;
      action: Action;
      why: string | null;
    }
  /** Throws away one load. */
  | { kind: "dump"; cargo: Cargo; action: Action }
  | { kind: "workshop"; train: number }
  /** Picks the player's other train. */
  | { kind: "train"; train: number }
  | { kind: "home"; city: CityId; action: Action; why: string | null }
  | {
      kind: "build";
      track: TrackId;
      cost: number;
      grant: number;
      /** Building it drives the Golden Spike. */
      spike: boolean;
      action: Action;
      why: string | null;
    }
  | {
      kind: "ride";
      choice: keyof RouteChoices;
      at: CityId;
      route: TripRoute;
      /** Its route is the one drawn. */
      shown: boolean;
      /** Why the train cannot set off. */
      stop: string | null;
    };

export type Picked = {
  selection: Selection | null;
  train: number;
  routeChoice: keyof RouteChoices;
};

const reason = (game: GameState, action: Action): string | null =>
  checkAction(game, action)?.message ?? null;

function buildToken(game: GameState, track: TrackId): Token {
  const player = game.players[game.current]!.id;
  const starter = game.phase.kind === "starterTrack";
  const action: Action = {
    type: starter ? "placeStarter" : "build",
    player,
    track,
  };
  return {
    kind: "build",
    track,
    cost: starter ? 0 : trackCost(game.rules, boardOf(game).tracks.get(track)!),
    grant: starter ? 0 : grantFor(game, track),
    spike: !starter && game.spikeBy === null && allSettled(game, track),
    action,
    why: reason(game, action),
  };
}

function arrows(game: GameState, index: number): Token[] {
  const player = game.players[game.current]!;
  const { position, movesLeft } = player.trains[index]!;
  if (movesLeft <= 0) return [];
  const board = boardOf(game);
  const tracks =
    position.at === "city"
      ? board.tracksAt.get(position.city)!
      : [position.track];
  return tracks.flatMap((track): Token[] => {
    const owner = ownerOf(game, track);
    if (owner === null) return [];
    const inCity = position.at === "city";
    const to = inCity
      ? otherEnd(board.tracks.get(track)!, position.city)
      : position.to;
    const toll = inCity && owner !== player.id ? game.rules.toll : 0;
    const action: Action = {
      type: "move",
      player: player.id,
      train: index,
      track,
    };
    return [
      { kind: "arrow", to, track, toll, action, why: reason(game, action) },
    ];
  });
}

/** The city's cargo, its order and the workshop, where the train stands. */
function atStation(game: GameState, index: number): Token[] {
  if (game.phase.kind !== "turn") return [];
  const player = game.players[game.current]!;
  const train = player.trains[index]!;
  if (train.position.at !== "city") return [];
  const { city: here } = train.position;
  const { isCapital, makes } = boardOf(game).cities.get(here)!;
  const order = game.orders[here]!;
  const load: Action = { type: "load", player: player.id, train: index };
  const deliver: Action = { type: "deliver", player: player.id, train: index };
  const tokens: Token[] = [
    {
      kind: "load",
      cargo: makes,
      left: loadsLeft(game, here),
      action: load,
      why: reason(game, load),
    },
    {
      kind: "deliver",
      order,
      pay: payFor(game, player.id, order),
      action: deliver,
      why: reason(game, deliver),
    },
  ];
  const more = UPGRADES.some(
    (upgrade) => upgradePrice(game.rules, player, train, upgrade) !== null,
  );
  if (isCapital && more && !game.phase.upgraded)
    tokens.push({ kind: "workshop", train: index });
  return tokens;
}

/** One for each different cargo aboard. */
function dumps(game: GameState, index: number): Token[] {
  const player = game.players[game.current]!;
  const { cargo: aboard } = player.trains[index]!;
  return [...new Set(aboard)].map((cargo) => ({
    kind: "dump",
    cargo,
    action: { type: "dump", player: player.id, train: index, cargo },
  }));
}

const tracksIn = (route: TripRoute): string =>
  route.steps.map(({ track }) => track).join();

function rides(
  game: GameState,
  trip: Trip,
  routeChoice: keyof RouteChoices,
): Token[] {
  const { choices, stops, pickup, train } = trip;
  const { position } = game.players[game.current]!.trains[train]!;
  const here = position.at === "city" ? position.city : null;
  // The ticket has to be claimed first.
  if (pickup && here === pickup.from) return [];
  if (here === stops.at(-1)) return [];
  const same = tracksIn(choices.fastest) === tracksIn(choices.cheapest);
  const keys: (keyof RouteChoices)[] = same
    ? ["fastest"]
    : ["fastest", "cheapest"];
  const tokens: Token[] = keys.map((choice) => ({
    kind: "ride",
    choice,
    at: stops[0]!,
    route: choices[choice],
    shown: same || choice === routeChoice,
    stop: nextMove(game, trip, choice).stop ?? null,
  }));
  const gap = choices[routeChoice].steps.find(({ owner }) => owner === null);
  if (gap) tokens.push(buildToken(game, gap.track));
  return tokens;
}

/** Everything the current player can press on the board. */
export function tokensFor(
  game: GameState,
  { selection, train, routeChoice }: Picked,
  trip: Trip | null = tripFor(game, train, selection),
): Token[] {
  const player = game.players[game.current]!;
  if (player.bot !== null) return [];
  switch (game.phase.kind) {
    case "gameOver":
      return [];
    case "chooseHome": {
      if (selection?.kind !== "city") return [];
      const { city } = selection;
      const action: Action = { type: "chooseHome", player: player.id, city };
      return [{ kind: "home", city, action, why: reason(game, action) }];
    }
    case "starterTrack":
      return selection?.kind === "track"
        ? [buildToken(game, selection.track)]
        : [];
    case "turn": {
      const others = [...player.trains.keys()].filter((i) => i !== train);
      const tokens: Token[] = [
        ...others.map((i): Token => ({ kind: "train", train: i })),
        ...arrows(game, train),
        ...atStation(game, train),
        ...dumps(game, train),
      ];
      if (trip) tokens.push(...rides(game, trip, routeChoice));
      if (
        selection?.kind === "track" &&
        ownerOf(game, selection.track) === null
      )
        tokens.push(buildToken(game, selection.track));
      return tokens;
    }
  }
}
