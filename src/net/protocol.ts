// What the online server and the browser send each other. Types and constants
// only: checking happens in schema.ts, so valibot stays out of the app.
import type { SpotId } from "../data/highwayMap.ts";
import type { Plan } from "../app/plan.ts";
import type { LogEntry } from "../app/save.ts";
import type { Action, GameState, PlayerId } from "../engine/index.ts";

/** Raise it when any of this changes shape, so older apps know to update. */
export const PROTOCOL_VERSION = 1;
export const WS_PATH = "/ws";
export const MAX_MESSAGE_BYTES = 64 * 1024;
export const MAX_NAME_LENGTH = 14;
/** Dots in a route. The longest way across the map is far shorter. */
export const MAX_ROUTE = 500;

/** The server pings this often, and drops a socket silent for longer than
 * `SERVER_IDLE_MS`. */
export const HEARTBEAT_MS = 15_000;
export const SERVER_IDLE_MS = 30_000;
/** The app reconnects when it has heard nothing for this long. */
export const CLIENT_SILENCE_MS = 25_000;
/** A player must be gone this long before others can hand them to a bot. */
export const STAND_IN_GRACE_MS = 5_000;

export const SEAT_CODE_DIGITS = 4;
export const HOST_CODE_DIGITS = 6;

export type Role = "host" | "seat" | "view";
export type RoomStatus = "lobby" | "playing" | "over" | "incompatible";

export type SeatView = {
  name: string;
  kind: "human" | "bot";
  connected: boolean;
  /** A bot is playing for this person until they take their seat back. */
  standIn: boolean;
};

/** This device's own seat. Nobody else is sent its route. */
export type OwnSeat = {
  seat: number;
  rejoinCode: string;
  plan: Plan;
  auto: boolean;
  /** The truck is following the route. */
  going: boolean;
};

export type RoomView = {
  code: string;
  /** Goes up with every change. */
  rev: number;
  status: RoomStatus;
  /** Seat i plays `seatPlayerId(i)`. */
  seats: SeatView[];
  /** As `redact` leaves it. Null in the lobby. */
  game: GameState | null;
  /** A big screen hosts this room. Without one everyone is on a phone, and
   * `leaderOf` says who runs the lobby. */
  tv: boolean;
  hostConnected: boolean;
  /** For the host and everyone seated, so that any of them can bring back a
   * lost TV. */
  hostRejoinCode: string | null;
  you: OwnSeat | null;
};

export type Auth =
  | { kind: "host"; token: string }
  | { kind: "seat"; token: string }
  | { kind: "view" };

/** What a seat does in a game. Each has an `id`, so one that is sent again
 * after a lost connection counts once. */
export type SeatMsg =
  | { t: "action"; id: string; action: Action }
  /** Only what changed. `going` sets the truck off, or stops it. */
  | {
      t: "route";
      id: string;
      /** `from` is where the truck stood when the route was drawn. It may have
       * driven on since. */
      plan?: { from: SpotId; steps: Plan };
      auto?: boolean;
      going?: boolean;
    };

export type ClientMsg =
  | { t: "hello"; proto: number; buildId: string; code: string; auth: Auth }
  /** In the lobby: takes a new seat. */
  | { t: "join"; name: string }
  | { t: "rename"; name: string }
  | { t: "leaveSeat" }
  | { t: "reclaimSeat"; rejoinCode: string }
  | { t: "reclaimHost"; rejoinCode: string }
  /** For whoever runs the lobby. */
  | { t: "addBot" }
  /** `rev` is the room it was picked in, as seats move up. */
  | { t: "removeSeat"; seat: number; rev: number }
  | { t: "start" }
  | SeatMsg
  | { t: "standIn"; seat: number; on: boolean }
  | { t: "revealCodes" }
  | { t: "ping"; n: number };

export type RejectCode =
  | "bad_message"
  | "proto_mismatch"
  | "no_room"
  | "bad_token"
  | "bad_code"
  | "rate_limited"
  | "forbidden"
  | "not_lobby"
  | "not_playing"
  | "room_full"
  | "too_few_players"
  | "too_soon"
  | "illegal"
  | "incompatible"
  | "unavailable";

export type ByeReason = "superseded" | "revoked" | "restarting";

export type ServerMsg =
  /** The first answer to hello, and again whenever the role changes. Replaces
   * all the app knows about the room. `log` is the whole log. */
  | {
      t: "welcome";
      proto: number;
      buildId: string;
      role: Role;
      room: RoomView;
      log: LogEntry[];
    }
  /** `log` is what is new since the last message. */
  | { t: "room"; room: RoomView; log: LogEntry[] }
  /** A new secret, for getting back in. */
  | { t: "credentials"; role: "host" | "seat"; token: string }
  | { t: "presence"; seats: boolean[]; hostConnected: boolean }
  | { t: "ack"; id: string }
  | { t: "reject"; id?: string; code: RejectCode; message: string }
  /** Why something on this seat's route did not happen. */
  | { t: "notice"; message: string }
  /** By seat. Null for bots. */
  | { t: "codes"; codes: (string | null)[] }
  | { t: "pong"; n: number }
  | { t: "bye"; reason: ByeReason };

// The HTTP API. A room gets a big screen unless it is asked for without one.
export const NEW_ROOM_PATH = { tv: "/api/rooms", phones: "/api/rooms?tv=no" };
/** `hostToken` is null without a big screen. */
export type CreateRoomResponse = { code: string; hostToken: string | null };
export type RoomInfoResponse = {
  code: string;
  status: RoomStatus;
  seats: number;
};

export const seatPlayerId = (seat: number): PlayerId => `p${seat}`;
