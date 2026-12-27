// What happens in a room, as a pure function: time, randomness and hashing come
// in through `RoomCtx`.
import { newBot } from "../src/app/newBot.ts";
import { isRoute, type Plan } from "../src/app/plan.ts";
import { GAME_VERSION } from "../src/app/save.ts";
import {
  autoStep,
  newTable,
  play,
  startGo,
  withBot,
  type Table,
} from "../src/app/table.ts";
import type { BotStyle } from "../src/bots/styles.ts";
import { mapFingerprint, type SpotId } from "../src/data/highwayMap.ts";
import { MAX_PLAYERS, MIN_PLAYERS } from "../src/engine/index.ts";
import { normalizeDigits } from "../src/net/codes.ts";
import { leaderOf } from "../src/net/leader.ts";
import {
  HOST_CODE_DIGITS,
  SEAT_CODE_DIGITS,
  STAND_IN_GRACE_MS,
  seatPlayerId,
  type ClientMsg,
  type RejectCode,
  type RoomStatus,
  type SeatMsg,
} from "../src/net/protocol.ts";
import {
  ROOM_DATA_VERSION,
  type RoomData,
  type SeatData,
} from "./roomTypes.ts";

/** Plays for people who are away. */
const STAND_IN: BotStyle = "allrounder";

export type Caller =
  | { kind: "host" }
  | { kind: "seat"; seat: number }
  | { kind: "view" }
  /** The server itself, for bots and trucks on their way. */
  | { kind: "system" };

export type RoomCmd =
  | Exclude<ClientMsg, { t: "hello" | "ping" | "revealCodes" }>
  /** The next thing nobody has to press anything for. */
  | { t: "step" };

export type RoomCtx = {
  now: number;
  /** 0 <= value < 1. */
  random: () => number;
  newToken: () => string;
  newRejoinCode: (digits: number) => string;
  newSeed: () => number;
  hash: (token: string) => string;
  /** How long a seat's person has been gone. Null while they are here. */
  awayFor: (seat: number) => number | null;
};

export type Reply =
  | { t: "ack"; id: string }
  /** Any device still using `revokes` loses its place. */
  | {
      t: "credentials";
      role: "host" | "seat";
      token: string;
      revokes: string | null;
    };

export type RoomResult =
  | {
      ok: true;
      /** The same one as before if nothing changed. */
      room: RoomData;
      reply?: Reply;
      /** For the person in `seat`. */
      notice?: { seat: number; message: string };
    }
  | { ok: false; code: RejectCode; message: string };

export function createRoom(
  code: string,
  ctx: RoomCtx,
  tv = true,
): { room: RoomData; hostToken: string | null } {
  const hostToken = tv ? ctx.newToken() : null;
  const room: RoomData = {
    v: ROOM_DATA_VERSION,
    code,
    createdAt: ctx.now,
    updatedAt: ctx.now,
    rev: 1,
    hostTokenHash: hostToken && ctx.hash(hostToken),
    hostRejoinCode: tv ? ctx.newRejoinCode(HOST_CODE_DIGITS) : null,
    seats: [],
    table: null,
    map: null,
  };
  return { room, hostToken };
}

/** A game from another version of the rules or the map cannot go on. */
export function statusOf({ v, table, map }: RoomData): RoomStatus {
  if (v !== ROOM_DATA_VERSION) return "incompatible";
  if (!table) return "lobby";
  if (table.game.version !== GAME_VERSION || map !== mapFingerprint())
    return "incompatible";
  return table.game.phase.kind === "gameOver" ? "over" : "playing";
}

/** Whether a big screen hosts the room. */
export const hasTv = ({ hostTokenHash }: RoomData): boolean =>
  hostTokenHash !== null;

/** Whether a bot is playing for the person in this seat. */
export const hasStandIn = ({ seats, table }: RoomData, seat: number): boolean =>
  seats[seat]!.bot === null &&
  (table?.game.players[seat]!.bot ?? null) !== null;

const fail = (code: RejectCode, message: string): RoomResult => ({
  ok: false,
  code,
  message,
});

const NO_SEAT = fail("forbidden", "You do not have a seat");
const HOST_ONLY = fail("forbidden", "Only the host can do that");
const STARTED = fail("not_lobby", "The game has already started");
const NOT_PLAYING = fail("not_playing", "There is no game going on");
const FULL = fail("room_full", "The table is full");

/** What is left of a route for a truck at `at`, without what it has driven
 * since the route was drawn. Null for one it cannot drive. */
function routeLeft(
  at: SpotId | null,
  { from, steps }: NonNullable<Extract<SeatMsg, { t: "route" }>["plan"]>,
): Plan | null {
  if (at === null) return null;
  const driven =
    at === from ? 0 : steps.findIndex(({ spot }) => spot === at) + 1;
  if (at !== from && driven === 0) return null;
  const left = steps.slice(driven);
  return isRoute(at, left) ? left : null;
}

/** What someone in a seat does during the game. */
function seatMove(table: Table, seat: number, msg: SeatMsg): Table | string {
  const { game } = table;
  if (msg.t === "action") {
    if (msg.action.player !== seatPlayerId(seat))
      return "You can only play your own seat";
    const played = play({ ...table, going: false }, msg.action);
    return played.notice ?? played.table;
  }
  let after = table;
  if (msg.plan) {
    const plan = routeLeft(game.players[seat]!.at, msg.plan);
    if (!plan) return "Your truck cannot drive that route from here";
    after = { ...after, plans: after.plans.with(seat, plan) };
  }
  if (msg.auto !== undefined)
    after = { ...after, auto: after.auto.with(seat, msg.auto) };
  if (seat !== game.current) return after;
  // A truck whose route changes waits to be sent off again.
  if (msg.plan || msg.going === false) after = { ...after, going: false };
  return msg.going ? startGo(after) : after;
}

export function reduceRoom(
  room: RoomData,
  caller: Caller,
  cmd: RoomCmd,
  ctx: RoomCtx,
): RoomResult {
  const status = statusOf(room);
  if (status === "incompatible")
    return fail(
      "incompatible",
      "This room is from another version of the game",
    );
  const { seats, table } = room;
  const inLobby = status === "lobby";
  const isHost = caller.kind === "host";
  const mine = caller.kind === "seat" ? caller.seat : null;
  const leads = (): boolean =>
    isHost ||
    (!hasTv(room) &&
      mine !== null &&
      mine ===
        leaderOf(
          seats.map(({ bot }, seat) => ({
            kind: bot === null ? "human" : "bot",
            connected: ctx.awayFor(seat) === null,
          })),
        ));

  const unchanged = (reply?: Reply): RoomResult => ({ ok: true, room, reply });
  const change = (
    edit: Partial<RoomData>,
    reply?: Reply,
  ): Extract<RoomResult, { ok: true }> => ({
    ok: true,
    room: { ...room, ...edit, rev: room.rev + 1, updatedAt: ctx.now },
    reply,
  });
  const changeSeat = (
    seat: number,
    edit: Partial<SeatData>,
    reply?: Reply,
  ): RoomResult =>
    change({ seats: seats.with(seat, { ...seats[seat]!, ...edit }) }, reply);

  switch (cmd.t) {
    case "join": {
      if (caller.kind !== "view")
        return fail("forbidden", "This device already has a place here");
      if (!inLobby) return STARTED;
      if (seats.length >= MAX_PLAYERS) return FULL;
      const token = ctx.newToken();
      const used = seats.map(({ rejoinCode }) => rejoinCode);
      let rejoinCode: string;
      do rejoinCode = ctx.newRejoinCode(SEAT_CODE_DIGITS);
      while (used.includes(rejoinCode));
      const seat: SeatData = {
        name: cmd.name,
        bot: null,
        tokenHash: ctx.hash(token),
        rejoinCode,
        lastId: null,
      };
      return change(
        { seats: [...seats, seat] },
        { t: "credentials", role: "seat", token, revokes: null },
      );
    }

    case "rename":
      if (mine === null) return NO_SEAT;
      if (!inLobby) return STARTED;
      return changeSeat(mine, { name: cmd.name });

    case "leaveSeat":
      if (mine === null) return NO_SEAT;
      if (!inLobby) return STARTED;
      return change({ seats: seats.toSpliced(mine, 1) });

    case "addBot": {
      if (!leads()) return HOST_ONLY;
      if (!inLobby) return STARTED;
      if (seats.length >= MAX_PLAYERS) return FULL;
      const names = seats.map(({ name }) => name);
      const bot: SeatData = {
        ...newBot(names, ctx.random),
        tokenHash: null,
        rejoinCode: null,
        lastId: null,
      };
      return change({ seats: [...seats, bot] });
    }

    case "removeSeat":
      if (!leads()) return HOST_ONLY;
      if (!inLobby) return STARTED;
      if (cmd.rev !== room.rev)
        return fail("bad_message", "The seats just changed. Try again.");
      if (!seats[cmd.seat]) return fail("bad_message", "There is no such seat");
      return change({ seats: seats.toSpliced(cmd.seat, 1) });

    case "start": {
      if (!leads()) return HOST_ONLY;
      if (!inLobby) return STARTED;
      if (seats.length < MIN_PLAYERS)
        return fail("too_few_players", `It takes ${MIN_PLAYERS} to play`);
      if (seats.every(({ bot }) => bot !== null))
        return fail("too_few_players", "At least one person has to play");
      return change({
        table: newTable(
          ctx.newSeed(),
          seats.map(({ name, bot }) => ({ name, bot })),
        ),
        map: mapFingerprint(),
      });
    }

    case "action":
    case "route": {
      if (mine === null) return NO_SEAT;
      const ack: Reply = { t: "ack", id: cmd.id };
      if (seats[mine]!.lastId === cmd.id) return unchanged(ack);
      if (!table || status !== "playing") return NOT_PLAYING;
      if (hasStandIn(room, mine))
        return fail("forbidden", "A bot is playing for you");
      const after = seatMove(table, mine, cmd);
      if (typeof after === "string") return fail("illegal", after);
      const seat = { ...seats[mine]!, lastId: cmd.id };
      return change({ table: after, seats: seats.with(mine, seat) }, ack);
    }

    case "step": {
      if (caller.kind !== "system") return fail("forbidden", "Not for players");
      if (!table || status !== "playing") return NOT_PLAYING;
      const { going, game } = table;
      const { table: after, notice } = autoStep(table);
      // Trying the same again would lead nowhere. A truck just stops.
      if (after.game === game && !going)
        return fail("illegal", notice ?? "There is nothing to do");
      const changed = change({ table: after });
      return notice === null
        ? changed
        : { ...changed, notice: { seat: game.current, message: notice } };
    }

    case "standIn": {
      if (!isHost && mine === null) return NO_SEAT;
      if (!table || status !== "playing") return NOT_PLAYING;
      const target = seats[cmd.seat];
      if (!target) return fail("bad_message", "There is no such seat");
      if (target.bot !== null)
        return fail("forbidden", `${target.name} is a bot already`);
      if (hasStandIn(room, cmd.seat) === cmd.on) return unchanged();
      if (mine !== cmd.seat) {
        if (!cmd.on)
          return fail(
            "forbidden",
            `Only ${target.name} can take the seat back`,
          );
        const away = ctx.awayFor(cmd.seat);
        if (away === null)
          return fail("forbidden", `${target.name} is still here`);
        if (away < STAND_IN_GRACE_MS)
          return fail("too_soon", `Give ${target.name} a moment to come back`);
      }
      return change({
        table: withBot(table, cmd.seat, cmd.on ? STAND_IN : null),
      });
    }

    case "reclaimSeat": {
      if (caller.kind !== "view" && mine === null)
        return fail("forbidden", "The host's screen cannot take a seat");
      const code = normalizeDigits(cmd.rejoinCode);
      const seat = seats.findIndex(({ rejoinCode }) => rejoinCode === code);
      if (seat < 0) return fail("bad_code", "No seat has that code");
      const token = ctx.newToken();
      const { tokenHash } = seats[seat]!;
      return changeSeat(
        seat,
        { tokenHash: ctx.hash(token) },
        { t: "credentials", role: "seat", token, revokes: tokenHash },
      );
    }

    case "reclaimHost": {
      if (normalizeDigits(cmd.rejoinCode) !== room.hostRejoinCode)
        return fail("bad_code", "That is not the host code");
      const token = ctx.newToken();
      return change(
        { hostTokenHash: ctx.hash(token) },
        {
          t: "credentials",
          role: "host",
          token,
          revokes: room.hostTokenHash,
        },
      );
    }
  }
}
