import type { Cargo, CityId, RegionId, TrackId } from "../data/railMap.ts";
import { connectedRegions } from "./network.ts";
import { starterPlayer } from "./setup.ts";
import type {
  GameState,
  Order,
  Player,
  PlayerId,
  Ticket,
  Upgrade,
} from "./types.ts";

/** Plain JSON, so it can be saved. */
export type GameChange =
  | { kind: "home"; player: PlayerId; city: CityId }
  | { kind: "starter"; player: PlayerId; track: TrackId }
  | { kind: "starterSkipped"; player: PlayerId }
  | { kind: "toll"; from: PlayerId; to: PlayerId; amount: number }
  | { kind: "delivered"; player: PlayerId; ticket: Ticket }
  | { kind: "claimed"; player: PlayerId; ticket: Ticket }
  | { kind: "loaded"; player: PlayerId; city: CityId; cargo: Cargo }
  | {
      kind: "filled";
      player: PlayerId;
      city: CityId;
      order: Order;
      pay: number;
    }
  | { kind: "dumped"; player: PlayerId; cargo: Cargo }
  | { kind: "connected"; player: PlayerId; region: RegionId }
  | {
      kind: "built";
      player: PlayerId;
      track: TrackId;
      cost: number;
      grant: number;
    }
  | { kind: "upgraded"; player: PlayerId; upgrade: Upgrade; cost: number }
  | { kind: "spike"; player: PlayerId; finalRound: number }
  | { kind: "turn"; player: PlayerId; round: number }
  | { kind: "gameOver"; winners: PlayerId[] };

const ticketsOf = (player: Player): Ticket[] =>
  player.trains.flatMap((train) => train.tickets);

const missingFrom = (tickets: Ticket[], others: Ticket[]): Ticket[] =>
  tickets.filter(({ id }) => !others.some((other) => other.id === id));

function newTrack(before: GameState, after: GameState): TrackId | null {
  const track = Object.keys(after.owners).find(
    (id) => !Object.hasOwn(before.owners, id),
  );
  return track === undefined ? null : Number(track);
}

function upgradeBetween(before: Player, after: Player): Upgrade {
  if (after.trains.length > before.trains.length) return "train";
  if (after.hasCrew !== before.hasCrew) return "crew";
  const faster = after.trains.some(
    ({ speed }, i) => speed !== before.trains[i]!.speed,
  );
  return faster ? "speed" : "slot";
}

/** A load, a delivery or a load thrown away: at most one per action. */
function cargoChanges(before: GameState, after: GameState): GameChange[] {
  const was = before.players[before.current]!;
  const now = after.players[before.current]!;
  const player = now.id;
  const pay = now.ledger.deliveries - was.ledger.deliveries;
  return was.trains.flatMap(({ position, cargo: had }, i): GameChange[] => {
    const has = now.trains[i]!.cargo;
    if (has.length === had.length) return [];
    if (has.length > had.length) {
      if (position.at !== "city") return [];
      const { city } = position;
      return [{ kind: "loaded", player, city, cargo: has.at(-1)! }];
    }
    if (pay > 0 && position.at === "city") {
      const { city } = position;
      const order = before.orders[city]!;
      return [{ kind: "filled", player, city, order, pay }];
    }
    const count = (cargo: Cargo[], one: Cargo) =>
      cargo.filter((c) => c === one).length;
    const cargo = had.find((one) => count(has, one) < count(had, one))!;
    return [{ kind: "dumped", player, cargo }];
  });
}

/** Who lost a starter pick because every track in reach was taken. */
function skippedPicks(before: GameState, after: GameState): PlayerId[] {
  const { players, rules } = after;
  if (after.phase.kind === "chooseHome") return [];
  let next: number;
  if (before.phase.kind === "starterTrack") next = before.phase.pick + 1;
  else if (before.phase.kind === "chooseHome") next = 0;
  else return [];
  const reached =
    after.phase.kind === "starterTrack"
      ? after.phase.pick
      : players.length * rules.starterTracks;
  const skipped: PlayerId[] = [];
  for (let pick = next; pick < reached; pick++)
    skipped.push(players[starterPlayer(pick, players.length)]!.id);
  return skipped;
}

/** What one action did, in the order it happened. */
export function changesBetween(
  before: GameState,
  after: GameState,
): GameChange[] {
  const changes: GameChange[] = [];
  const seat = before.current;
  const was = before.players[seat]!;
  const now = after.players[seat]!;
  const player = now.id;
  const spent = (key: "track" | "grants" | "tollsPaid" | "upgrades") =>
    now.ledger[key] - was.ledger[key];

  if (now.home !== null && now.home !== was.home)
    changes.push({ kind: "home", player, city: now.home });

  const track = newTrack(before, after);
  if (track !== null) {
    if (before.phase.kind === "starterTrack")
      changes.push({ kind: "starter", player, track });
    else
      changes.push({
        kind: "built",
        player,
        track,
        cost: spent("track"),
        grant: spent("grants"),
      });
    const connected = connectedRegions(before, player);
    for (const region of connectedRegions(after, player))
      if (!connected.includes(region))
        changes.push({ kind: "connected", player, region });
  }

  const amount = spent("tollsPaid");
  const payee = after.players.find(
    ({ ledger }, i) =>
      ledger.tollsReceived > before.players[i]!.ledger.tollsReceived,
  );
  if (payee) changes.push({ kind: "toll", from: player, to: payee.id, amount });

  const had = ticketsOf(was);
  const has = ticketsOf(now);
  for (const ticket of missingFrom(had, has))
    changes.push({ kind: "delivered", player, ticket });
  for (const ticket of missingFrom(has, had))
    changes.push({ kind: "claimed", player, ticket });

  changes.push(...cargoChanges(before, after));

  const cost = spent("upgrades");
  if (cost > 0) {
    const upgrade = upgradeBetween(was, now);
    changes.push({ kind: "upgraded", player, upgrade, cost });
  }

  if (before.spikeBy === null && after.spikeBy !== null)
    changes.push({
      kind: "spike",
      player: after.spikeBy,
      finalRound: after.finalRound!,
    });

  for (const skipped of skippedPicks(before, after))
    changes.push({ kind: "starterSkipped", player: skipped });

  if (after.phase.kind === "gameOver") {
    if (before.phase.kind !== "gameOver")
      changes.push({ kind: "gameOver", winners: after.phase.winners });
  } else if (
    after.phase.kind === "turn" &&
    (before.phase.kind !== "turn" ||
      before.current !== after.current ||
      before.round !== after.round)
  ) {
    const { id } = after.players[after.current]!;
    changes.push({ kind: "turn", player: id, round: after.round });
  }
  return changes;
}
