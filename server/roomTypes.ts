import type { Table } from "../src/app/table.ts";
import type { BotStyle } from "../src/bots/styles.ts";

/** Raise it when `RoomData` or `Table` changes shape, so that rooms from before
 * are refused. No need if those still fit, as when something can now be null. */
export const ROOM_DATA_VERSION = 1;

export type SeatData = {
  name: string;
  /** What kind of bot. Null for a person. */
  bot: BotStyle | null;
  /** SHA-256 of the seat's secret. Null for a bot. */
  tokenHash: string | null;
  /** Typed in to take the seat back on another device. Null for a bot. */
  rejoinCode: string | null;
  /** Of the last thing this seat did, so it counts once if sent again. */
  lastId: string | null;
};

/** What is stored of a room. Who is connected is not. */
export type RoomData = {
  v: typeof ROOM_DATA_VERSION;
  code: string;
  createdAt: number;
  updatedAt: number;
  /** Goes up with every change. An older one is never stored over a newer. */
  rev: number;
  /** Both are null in a room without a big screen. */
  hostTokenHash: string | null;
  hostRejoinCode: string | null;
  /** In turn order. */
  seats: SeatData[];
  /** Null until the game starts. A person whose player has a bot style has a
   * bot standing in for them. */
  table: Table | null;
  /** The map the game started on. */
  map: string | null;
};
