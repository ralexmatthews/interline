import type { RoomData } from "../roomTypes.ts";
import type { RoomStore } from "./types.ts";

/** For tests, and for playing without a database. Keeps JSON, so nothing works
 * here that would not work in Postgres. */
export function createMemoryRoomStore(): RoomStore {
  const rooms = new Map<string, string>();
  const read = (code: string): RoomData | null =>
    JSON.parse(rooms.get(code) ?? "null");

  return {
    load: async (code) => read(code),
    save: async (room) => {
      const before = read(room.code);
      if (!before || before.rev < room.rev)
        rooms.set(room.code, JSON.stringify(room));
    },
    sweep: async (before) => {
      const old = [...rooms.keys()].filter(
        (code) => read(code)!.updatedAt < before,
      );
      for (const code of old) rooms.delete(code);
      return old.length;
    },
    close: async () => {},
  };
}
