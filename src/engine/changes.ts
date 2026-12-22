import type { CityId, TrackId } from "../data/railMap.ts";
import { starterPlayer } from "./setup.ts";
import type { GameState, Player, PlayerId, Ticket, Upgrade } from "./types.ts";

/** Plain JSON, so it can be saved. */
export type GameChange =
  | { kind: "home"; player: PlayerId; city: CityId }
  | { kind: "starter"; player: PlayerId; track: TrackId; cost: number }
  | { kind: "starterSkipped"; player: PlayerId }
  | { kind: "toll"; from: PlayerId; to: PlayerId; amount: number }
  | { kind: "delivered"; player: PlayerId; ticket: Ticket }
  | { kind: "claimed"; player: PlayerId; ticket: Ticket }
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

/** Who lost a starter pick because no track was in reach of their cash. */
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
    const cost = spent("track");
    if (before.phase.kind === "starterTrack")
      changes.push({ kind: "starter", player, track, cost });
    else
      changes.push({
        kind: "built",
        player,
        track,
        cost,
        grant: spent("grants"),
      });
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
