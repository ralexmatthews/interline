import { afterEach, describe, expect, it, vi } from "vitest";
import type { ServerMsg } from "../src/net/protocol.ts";
import {
  IDLE_EVICT_MS,
  NEW_ROOMS,
  NEW_ROOMS_MS,
  SWEEP_INTERVAL_MS,
} from "./config.ts";
import {
  RoomManager,
  ShuttingDownError,
  TooManyRoomsError,
  type RoomClient,
} from "./rooms.ts";
import { createMemoryRoomStore } from "./store/memory.ts";
import type { RoomStore } from "./store/types.ts";
import { createFakeClock } from "./testing/fakeClock.ts";

const DAY = 24 * 60 * 60 * 1000;

afterEach(() => void vi.restoreAllMocks());

/** Lets every promise that can go on do so. */
const settle = () => new Promise((resolve) => setImmediate(resolve));

function setUp(edit: Partial<RoomStore> = {}) {
  const memory = createMemoryRoomStore();
  const store = { ...memory, ...edit };
  const clock = createFakeClock();
  const manager = new RoomManager({ store, clock, roomTtlMs: 14 * DAY });
  return { memory, clock, manager };
}

async function host(manager: RoomManager) {
  const { code, hostToken } = await manager.create();
  const got: ServerMsg[] = [];
  const client: RoomClient = {
    send: (msg) => void got.push(msg),
    bye: (reason) => void got.push({ t: "bye", reason }),
  };
  const auth = { kind: "host", token: hostToken! } as const;
  expect(await manager.attach(code, client, auth)).toBeNull();
  return { code, client, got };
}

describe("rooms", () => {
  it("saves again when the database was away, and only the latest", async () => {
    const complain = vi.spyOn(console, "error").mockImplementation(() => {});
    let works = true;
    const saved: number[] = [];
    const memory = createMemoryRoomStore();
    const { clock, manager } = setUp({
      load: memory.load,
      save: async (room) => {
        if (!works) throw new Error("away");
        saved.push(room.seats.length);
        await memory.save(room);
      },
    });
    const { code, client } = await host(manager);
    works = false;
    for (let i = 0; i < 3; i++) manager.command(client, { t: "addBot" });
    await settle();
    expect(manager.peek(code)!.seats).toHaveLength(3);
    expect(complain).toHaveBeenCalledOnce();
    expect((await memory.load(code))!.seats).toHaveLength(0);

    works = true;
    clock.advance(2_000);
    await settle();
    expect(saved).toEqual([0, 3]);
    expect((await memory.load(code))!.seats).toHaveLength(3);
  });

  it("leave memory once nobody is there, and come back from the store", async () => {
    const { clock, manager } = setUp();
    const { code, client } = await host(manager);
    manager.command(client, { t: "addBot" });
    await settle();
    manager.startSweeping();

    clock.advance(SWEEP_INTERVAL_MS);
    await settle();
    expect(manager.peek(code)).not.toBeNull();

    manager.detach(client);
    clock.advance(IDLE_EVICT_MS + SWEEP_INTERVAL_MS);
    await settle();
    expect(manager.peek(code)).toBeNull();
    expect(await manager.info(code)).toMatchObject({ code, seats: 1 });
    expect(await manager.attach(code, client, { kind: "view" })).toBeNull();
    expect(manager.peek(code)!.seats).toHaveLength(1);
  });

  it("are deleted after two weeks without a change", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const { clock, manager } = setUp();
    const { code, client } = await host(manager);
    manager.detach(client);
    clock.advance(13 * DAY);
    await manager.sweep();
    expect(await manager.info(code)).not.toBeNull();
    clock.advance(2 * DAY);
    await manager.sweep();
    expect(await manager.info(code)).toBeNull();
  });

  it("are not made without end", async () => {
    const { clock, manager } = setUp();
    for (let i = 0; i < NEW_ROOMS; i++) await manager.create();
    await expect(manager.create()).rejects.toThrow(TooManyRoomsError);
    clock.advance(NEW_ROOMS_MS);
    await expect(manager.create()).resolves.toBeTruthy();
  });

  it("are saved before the server stops, which then turns people away", async () => {
    const { memory, manager } = setUp();
    const { code, client, got } = await host(manager);
    manager.command(client, { t: "addBot" });
    await manager.shutdown();
    expect((await memory.load(code))!.seats).toHaveLength(1);
    expect(got.at(-1)).toEqual({ t: "bye", reason: "restarting" });
    expect(await manager.attach(code, client, { kind: "view" })).toMatchObject({
      code: "unavailable",
    });
    await expect(manager.create()).rejects.toThrow(ShuttingDownError);
  });
});
