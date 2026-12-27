import type { RoomData } from "../roomTypes.ts";

export type RoomStore = {
  load: (code: string) => Promise<RoomData | null>;
  /** Does nothing if what is stored is just as new or newer. */
  save: (room: RoomData) => Promise<void>;
  /** Deletes rooms last changed before this time. Gives how many. */
  sweep: (before: number) => Promise<number>;
  close: () => Promise<void>;
};
