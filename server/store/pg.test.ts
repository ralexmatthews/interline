import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { onRoad } from "../testing/rooms.ts";
import { testRoomStore } from "./contract.ts";
import { createPgRoomStore } from "./pg.ts";

/** See docs/DEPLOY.md. Without it these tests are skipped. */
const database = process.env.TEST_DATABASE_URL;

describe.skipIf(!database)("rooms in Postgres", () => {
  // In a schema of its own, so it never touches real rooms or another run.
  const schema = `interline_test_${process.pid}`;
  let admin: postgres.Sql;
  let url: string;

  beforeAll(async () => {
    admin = postgres(database!, { max: 1, onnotice: () => {} });
    await admin`CREATE SCHEMA ${admin(schema)}`;
    const own = new URL(database!);
    own.searchParams.set("search_path", schema);
    url = own.toString();
  });
  afterAll(async () => {
    await admin`DROP SCHEMA ${admin(schema)} CASCADE`;
    await admin.end();
  });

  const make = async () => {
    const store = await createPgRoomStore(url, { attempts: 1 });
    await admin`TRUNCATE ${admin(schema)}.interline_rooms`;
    return store;
  };
  testRoomStore(make);

  it("keeps the newest room when saves race", async () => {
    const store = await make();
    const { room } = onRoad();
    await Promise.all([3, 5, 4].map((rev) => store.save({ ...room, rev })));
    expect((await store.load(room.code))!.rev).toBe(5);
    await store.close();
  });
});

describe("a database that is not there", () => {
  it("stops the server from starting", async () => {
    const nowhere = "postgres://x:x@127.0.0.1:1/x";
    await expect(createPgRoomStore(nowhere, { attempts: 1 })).rejects.toThrow(
      "cannot be reached",
    );
  });
});
