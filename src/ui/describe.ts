import type { LogEntry } from "../app/save.ts";
import { spotAt, STRETCHES, type SpotId } from "../data/highwayMap.ts";
import type {
  GameEvent,
  GameState,
  PlayerId,
  Upgrade,
} from "../engine/index.ts";

export const money = (amount: number): string =>
  `$${amount.toLocaleString("en-US")}`;

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${count} ${count === 1 ? one : many}`;

export const listOf = (items: readonly string[], and = "and"): string =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} ${and} ${items.at(-1)}`;

export function nameOf(state: GameState, player: PlayerId): string {
  return state.players.find((p) => p.id === player)?.name ?? player;
}

/** Dots have no name of their own. */
export function placeName(id: SpotId): string {
  if (spotAt(id).kind !== "dot") return id;
  const { spots } = STRETCHES[Number(id.split(".")[0])]!;
  return `between ${spots[0]} and ${spots.at(-1)}`;
}

/** "in Denver", or "between Denver and Limon". */
export const inPlace = (id: SpotId): string =>
  spotAt(id).kind === "dot" ? placeName(id) : `in ${id}`;

export const UPGRADE_NAMES: Record<Upgrade, string> = {
  sleeper: "Sleeper cab",
  radar: "Radar detector",
};

export function describeEvent(event: GameEvent, state: GameState): string {
  const name = (player: PlayerId) => nameOf(state, player);
  switch (event.kind) {
    case "started":
      return `${name(event.player)} starts in ${event.city}`;
    case "day":
      return `Day ${event.day}: ${name(event.player)}`;
    case "pickedUp": {
      const { from, to, pay } = event.job;
      return `${name(event.player)} takes a job from ${from} to ${to} for ${money(pay)}`;
    }
    case "delivered":
      return `${name(event.player)} delivers to ${event.job.to} for ${money(event.job.pay)}`;
    case "boughtHighway":
      return `${name(event.player)} buys ${event.highway} for ${money(event.price)}`;
    case "boughtUpgrade":
      return `${name(event.player)} buys a ${UPGRADE_NAMES[event.upgrade].toLowerCase()} for ${money(event.price)}`;
    case "soldOut":
      return "Every highway is sold. Cannonball runs are open";
    case "night": {
      const { player, highway, to, paid } = event;
      if (to === player) return `${name(player)} sleeps free on ${highway}`;
      const payee = to === null ? "the bank" : name(to);
      return `${name(player)} sleeps on ${highway} and pays ${payee} ${money(paid)}`;
    }
    case "runStarted":
      return `${name(event.player)} starts a cannonball run to ${event.to}`;
    case "runFinished":
      return `${name(event.player)} finishes the cannonball run and wins ${money(event.prize)}`;
    case "gameOver":
      return event.winners.length === 1
        ? `${name(event.winners[0]!)} wins`
        : `${listOf(event.winners.map(name))} share the win`;
  }
}

/** Newest day first, each player's under their own heading. */
export function newestFirst(log: readonly LogEntry[]): LogEntry[] {
  const days: LogEntry[][] = [[]];
  for (const entry of log) {
    if (entry.event.kind === "day") days.push([entry]);
    else days.at(-1)!.push(entry);
  }
  return days.toReversed().flatMap((day) => {
    const heading = day[0]?.event.kind === "day" ? 1 : 0;
    return [...day.slice(0, heading), ...day.slice(heading).toReversed()];
  });
}
