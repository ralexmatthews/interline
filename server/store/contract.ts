import { afterEach, beforeEach, expect, it } from "vitest";
import type { RoomData } from "../roomTypes.ts";
import { onRoad } from "../testing/rooms.ts";
import type { RoomStore } from "./types.ts";

const { room } = onRoad();
const roomWith = (edit: Partial<RoomData>): RoomData => ({ ...room, ...edit });

/** What every kind of store has to do. */
export function testRoomStore(make: () => Promise<RoomStore>): void {
  let store: RoomStore;
  beforeEach(async () => {
    store = await make();
  });
  afterEach(() => store.close());

  it("gives back what it was given", async () => {
    await store.save(room);
    expect(await store.load("ABCD")).toEqual(room);
    expect(await store.load("WXYZ")).toBeNull();
  });

  it("never puts an older room over a newer one", async () => {
    await store.save(roomWith({ rev: 5, hostRejoinCode: "5" }));
    for (const rev of [4, 5])
      await store.save(roomWith({ rev, hostRejoinCode: "older" }));
    expect((await store.load("ABCD"))!.hostRejoinCode).toBe("5");
    await store.save(roomWith({ rev: 6, hostRejoinCode: "6" }));
    expect((await store.load("ABCD"))!.hostRejoinCode).toBe("6");
  });

  it("deletes rooms nobody has touched", async () => {
    await store.save(roomWith({ code: "QUIT", updatedAt: 100_000 }));
    await store.save(roomWith({ code: "KEEP", updatedAt: 900_000 }));
    expect(await store.sweep(500_000)).toBe(1);
    expect(await store.load("QUIT")).toBeNull();
    expect(await store.load("KEEP")).not.toBeNull();
  });
}
