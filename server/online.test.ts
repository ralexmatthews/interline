import { afterEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { createNet } from "../src/app/netStore.ts";
import { memoryStorage } from "../src/app/testStorage.ts";
import { waysBetween } from "../src/engine/index.ts";
import type { SocketLike } from "../src/net/client.ts";
import { leaderOf } from "../src/net/leader.ts";
import { WS_PATH } from "../src/net/protocol.ts";
import { startServer, type RunningServer } from "./index.ts";
import { SECURE } from "./rooms.ts";
import { createMemoryRoomStore } from "./store/memory.ts";

// The stores of the app, connected to a real server.

const store = createMemoryRoomStore();
let server: RunningServer;
let stops: (() => void)[] = [];

const serve = async (port = 0) => {
  // With this seed, the first seat goes first.
  const random = { ...SECURE, seed: () => 7 };
  server = await startServer({ port, store, pauseScale: 0, random });
};
afterEach(async () => {
  for (const stop of stops) stop();
  stops = [];
  await server.crash();
});

/** A browser with one tab, at this address. */
function device(path = "/", storage = memoryStorage()) {
  const window = new EventTarget();
  const { port } = server;
  let ids = 0;
  let socket: WebSocket;
  const net = createNet({
    open: () =>
      (socket = new WebSocket(
        `ws://localhost:${port}${WS_PATH}`,
      )) as unknown as SocketLike,
    onOutdated: () => {},
    buildId: "dev",
    window,
    document: Object.assign(new EventTarget(), { visibilityState: "visible" }),
    fetch: (url, init) => fetch(`http://localhost:${port}${url}`, init),
    storage,
    history: {
      pushState: (_data, _title, url) => (path = String(url)),
      replaceState: (_data, _title, url) => (path = String(url)),
    },
    path: () => path,
    newId: () => `${++ids}`,
  });
  net.start();
  stops.push(() => net.store.getState().leave());
  return {
    net: net.store.getState,
    play: net.game.getState,
    path: () => path,
    storage,
    /** As when the phone loses its signal. */
    loseSignal: () => socket.terminate(),
    back: (to: string) => {
      path = to;
      window.dispatchEvent(new Event("popstate"));
    },
  };
}
type Device = ReturnType<typeof device>;

const until = (test: () => unknown) =>
  expect.poll(test, { interval: 5, timeout: 5_000 });

/** Ann and Bo on their phones, and a TV. */
async function party() {
  await serve();
  const tv = device();
  await tv.net().host("tv");
  await until(() => tv.net().role).toBe("host");
  const { code } = tv.net().room!;
  expect(tv.path()).toBe(`/tv/${code}`);
  const phones: Device[] = [];
  for (const name of ["Ann", "Bo"]) {
    const phone = device(`/r/${code.toLowerCase()}`);
    await until(() => phone.net().role).toBe("view");
    expect(phone.path()).toBe(`/r/${code}`);
    phone.net().send({ t: "join", name });
    await until(() => phone.net().role).toBe("seat");
    phones.push(phone);
  }
  tv.net().send({ t: "start" });
  const [ann, bo] = phones as [Device, Device];
  await until(() => ann.play().game?.phase.kind).toBe("chooseStart");
  for (const [i, city] of ["Denver", "Miami"].entries()) {
    await until(() => phones[i]!.play().game?.current).toBe(i);
    const action = { type: "chooseStart", player: `p${i}`, city } as const;
    expect(phones[i]!.play().act(action)).toBe(true);
  }
  // Until then, Bo's phone could still show Bo picking a city.
  for (const each of [tv, ann, bo])
    await until(() => each.play().game?.phase.kind).toBe("turn");
  return { code, tv, ann, bo };
}

const way = waysBetween("Denver", "Kansas City")[0]!.path;

describe("the app, online", () => {
  it("drives a route drawn on a phone, with everyone watching", async () => {
    const { tv, ann, bo } = await party();
    ann.play().addLeg(way);
    ann.play().setAuto(0, true);
    ann.play().startGo();
    // Auto drive ends the day too.
    await until(() => bo.play().game!.current).toBe(1);
    const { at } = bo.play().game!.players[0]!;
    expect(way).toContain(at);
    await until(() => ann.play().game!.current).toBe(1);
    expect(ann.play().plans[0]!.length).toBe(way.length - way.indexOf(at!) - 1);
    expect(ann.play()).toMatchObject({ auto: [true, false], going: false });
    // Routes are nobody else's business.
    expect(bo.play().plans).toEqual([[], []]);
    expect(tv.play()).toMatchObject({ seat: null, plans: [[], []] });
    expect(tv.play().log).toEqual(ann.play().log);
    expect(tv.play().floats).toHaveLength(1);
  });

  it("starts a room for phones only on one of them", async () => {
    await serve();
    const ann = device();
    await ann.net().host("phones");
    await until(() => ann.net().role).toBe("view");
    const { code, tv } = ann.net().room!;
    expect(tv).toBe(false);
    expect(ann.path()).toBe(`/r/${code}`);
    ann.net().send({ t: "join", name: "Ann" });
    await until(() => ann.net().role).toBe("seat");
    const bo = device(`/r/${code}`);
    await until(() => bo.net().role).toBe("view");
    bo.net().send({ t: "join", name: "Bo" });
    await until(() => bo.net().role).toBe("seat");

    // Bo can go on alone while Ann's phone is gone.
    expect(leaderOf(bo.net().room!.seats)).toBe(0);
    ann.net().leave();
    await until(() => leaderOf(bo.net().room!.seats)).toBe(1);
    bo.net().send({ t: "start" });
    await until(() => bo.play().game?.phase.kind).toBe("chooseStart");
    ann.net().open(ann.net().last!);
    await until(() => ann.play().game?.phase.kind).toBe("chooseStart");
    expect(ann.play().seat).toBe(0);
  });

  it("goes on where it was after a lost signal and a reload", async () => {
    const { ann, code } = await party();
    ann.loseSignal();
    ann.play().addLeg(way);
    await until(() => ann.net().connection).toBe("reconnecting");
    await until(() => ann.net().connection).toBe("open");
    const kept = () => server.manager.peek(code)!.table!.plans[0]!.length;
    await until(kept).toBe(way.length);

    const again = device(`/r/${code}`, ann.storage);
    await until(() => again.play().plans[0]?.length).toBe(way.length);
    expect(again.net().role).toBe("seat");
    await until(() => ann.net().closed).toBe("superseded");
    ann.net().resume();
    await until(() => ann.net().connection).toBe("open");
    await until(() => again.net().closed).toBe("superseded");
  });

  it("finds its way back after the server was away", async () => {
    const { ann, bo } = await party();
    const { port } = server;
    await server.shutdown();
    await until(() => bo.net().connection).toBe("reconnecting");
    ann.play().addLeg(way);
    ann.play().startGo();
    await serve(port);
    await until(() => bo.play().game!.players[0]!.at).not.toBe("Denver");
    await until(() => ann.play().going).toBe(false);
    expect(ann.play().notice).toBeNull();
  });

  it("turns a lost TV into another one, and offers the last room", async () => {
    const { ann, tv, code } = await party();
    const { hostRejoinCode } = ann.net().room!;
    const spare = device(`/tv/${code}`);
    await until(() => spare.net().role).toBe("view");
    spare.net().send({ t: "reclaimHost", rejoinCode: "000" });
    await until(() => spare.net().error).not.toBeNull();
    spare.net().send({ t: "reclaimHost", rejoinCode: hostRejoinCode! });
    await until(() => spare.net().role).toBe("host");
    await until(() => tv.net().role).toBe("view");
    expect(tv.storage.length).toBe(1);

    spare.back("/");
    expect(spare.net()).toMatchObject({ route: { kind: "local" }, room: null });
    expect(spare.play().game).toBeNull();
    expect(spare.net().last).toEqual({ kind: "tv", code });
    await until(() => ann.net().room!.hostConnected).toBe(false);
    spare.net().open(spare.net().last!);
    await until(() => spare.net().role).toBe("host");
  });

  it("says when a room or the server is not there", async () => {
    await serve();
    const phone = device("/r/ZZZZ");
    await until(() => phone.net().closed).toBe("no_room");
    expect(phone.net().last).toBeNull();
    phone.net().leave();
    expect(phone.path()).toBe("/");
    phone.net().send({ t: "start" });
    expect(phone.net().error).toContain("Not connected");
    await server.shutdown();
    await phone.net().host("phones");
    expect(phone.net().error).toContain("cannot be reached");
    expect(phone.net().route).toEqual({ kind: "local" });
  });
});
