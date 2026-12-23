import type { LogEntry } from "../app/save.ts";
import type { RegionId, TrackId } from "../data/railMap.ts";
import {
  boardOf,
  type GameChange,
  type GameState,
  type PlayerId,
  type Upgrade,
} from "../engine/index.ts";

export const money = (amount: number): string =>
  `$${amount.toLocaleString("en-US")}`;

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

export const listOf = (items: string[]): string =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

export function nameOf(state: GameState, player: PlayerId): string {
  return state.players.find((p) => p.id === player)?.name ?? player;
}

export function trackName(state: GameState, id: TrackId): string {
  const { from, to } = boardOf(state).tracks.get(id)!;
  return `${from}–${to}`;
}

/** What connecting a region gives. */
export function rewardFor(state: GameState, region: RegionId): string {
  const cargo = boardOf(state).specialties.get(region);
  return cargo
    ? `double pay for ${cargo}`
    : `${plural(state.rules.connectedLoads, "load")} a turn from its cities`;
}

const BOUGHT: Record<Upgrade, string> = {
  speed: "a faster train",
  slot: "another cargo slot",
  crew: "a second construction crew",
  train: "a second train",
};

export function describeChange(change: GameChange, state: GameState): string {
  const name = (player: PlayerId) => nameOf(state, player);
  switch (change.kind) {
    case "home":
      return `${name(change.player)} starts in ${change.city}`;
    case "starter":
      return `${name(change.player)} places ${trackName(state, change.track)}`;
    case "starterSkipped":
      return `${name(change.player)} has no starter track within reach and skips`;
    case "toll":
      return `${name(change.from)} pays ${name(change.to)} a ${money(change.amount)} toll`;
    case "delivered":
      return `${name(change.player)} delivers ${change.ticket.from} to ${change.ticket.to} for ${money(change.ticket.payout)}`;
    case "claimed":
      return `${name(change.player)} claims ${change.ticket.from} to ${change.ticket.to}`;
    case "loaded":
      return `${name(change.player)} loads ${change.cargo} in ${change.city}`;
    case "filled": {
      const { cargo, loads } = change.order;
      return `${name(change.player)} delivers ${plural(loads, "load")} of ${cargo} to ${change.city} for ${money(change.pay)}`;
    }
    case "dumped":
      return `${name(change.player)} throws away 1 load of ${change.cargo}`;
    case "connected": {
      const reward = rewardFor(state, change.region);
      return `${name(change.player)} connects ${change.region} and gets ${reward}`;
    }
    case "built": {
      const grant =
        change.grant > 0 ? ` and gets a ${money(change.grant)} land grant` : "";
      return `${name(change.player)} builds ${trackName(state, change.track)} for ${money(change.cost)}${grant}`;
    }
    case "upgraded":
      return `${name(change.player)} buys ${BOUGHT[change.upgrade]} for ${money(change.cost)}`;
    case "spike":
      return `${name(change.player)} drives the Golden Spike. Round ${change.finalRound} is the last.`;
    case "turn":
      return `Round ${change.round}: ${name(change.player)}`;
    case "gameOver":
      return change.winners.length === 1
        ? `${name(change.winners[0]!)} wins`
        : `${listOf(change.winners.map(name))} share the win`;
  }
}

/** Newest turn first, each under its own heading. */
export function newestFirst(log: LogEntry[]): LogEntry[] {
  const turns: LogEntry[][] = [[]];
  for (const entry of log) {
    if (entry.change.kind === "turn") turns.push([entry]);
    else turns.at(-1)!.push(entry);
  }
  return turns.toReversed().flatMap((turn) => {
    const heading = turn[0]?.change.kind === "turn" ? 1 : 0;
    return [...turn.slice(0, heading), ...turn.slice(heading).toReversed()];
  });
}
