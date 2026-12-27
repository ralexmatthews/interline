import postgres from "postgres";
import type { RoomData } from "../roomTypes.ts";
import type { RoomStore } from "./types.ts";

/** Makes its table if there is none, named so that another game can use the same
 * database. The database may start after the server, so it tries a few times. */
export async function createPgRoomStore(
  url: string,
  { attempts = 6, retryMs = 500 }: { attempts?: number; retryMs?: number } = {},
): Promise<RoomStore> {
  const sql = postgres(url, {
    max: 5,
    idle_timeout: 60,
    connect_timeout: 10,
    // A database that cannot be reached must not hold up a save for good.
    queue_timeout: 15,
    query_timeout: 15,
    onnotice: () => {},
  });

  for (let attempt = 1; ; attempt++) {
    try {
      await sql`
        CREATE TABLE IF NOT EXISTS interline_rooms (
          code text PRIMARY KEY,
          data jsonb NOT NULL,
          rev integer NOT NULL,
          updated_at timestamptz NOT NULL
        )`;
      await sql`
        CREATE INDEX IF NOT EXISTS interline_rooms_updated_at_idx ON interline_rooms (updated_at)`;
      break;
    } catch (error) {
      if (attempt >= attempts) {
        await sql.end({ timeout: 1 }).catch(() => {});
        throw new Error("The database cannot be reached", { cause: error });
      }
      const wait = retryMs * 2 ** (attempt - 1);
      console.warn(`No database yet (${error}). Trying again in ${wait} ms.`);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }

  return {
    load: async (code) => {
      const [row] = await sql<{ data: RoomData }[]>`
        SELECT data FROM interline_rooms WHERE code = ${code}`;
      return row?.data ?? null;
    },
    save: async (room) => {
      await sql`
        INSERT INTO interline_rooms (code, data, rev, updated_at)
        VALUES (
          ${room.code},
          ${sql.json(room as unknown as postgres.JSONValue)},
          ${room.rev},
          to_timestamp(${room.updatedAt / 1000})
        )
        ON CONFLICT (code) DO UPDATE SET
          data = EXCLUDED.data,
          rev = EXCLUDED.rev,
          updated_at = EXCLUDED.updated_at
        WHERE interline_rooms.rev < EXCLUDED.rev`;
    },
    sweep: async (before) => {
      const { count } = await sql`
        DELETE FROM interline_rooms WHERE updated_at < to_timestamp(${before / 1000})`;
      return count;
    },
    close: () => sql.end({ timeout: 5 }),
  };
}
