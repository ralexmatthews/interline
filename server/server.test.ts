import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { expectSound } from "../src/engine/testUtils.ts";
import { PROTOCOL_VERSION, STAND_IN_GRACE_MS } from "../src/net/protocol.ts";
import { WRONG_CODES } from "./config.ts";
import { startServer, type RunningServer, type StartOptions } from "./index.ts";
import { SECURE } from "./rooms.ts";
import { realClock, type Clock } from "./scheduler.ts";
import { createMemoryRoomStore } from "./store/memory.ts";
import {
  makePhoneRoom,
  makeRoom,
  playSeat,
  takeSeat,
  TestClient,
} from "./testing/client.ts";
import { way } from "./testing/rooms.ts";

const running: RunningServer[] = [];
async function serve(options: Partial<StartOptions> = {}) {
  const store = createMemoryRoomStore();
  const server = await startServer({
    port: 0,
    store,
    pauseScale: 0,
    // With this seed, the first seat goes first.
    random: { ...SECURE, seed: () => 7 },
    ...options,
  });
  running.push(server);
  return server;
}
afterEach(async () => {
  await Promise.all(running.splice(0).map((server) => server.crash()));
});

/** Two people and the big screen, in a game that has just started. */
async function started(server: RunningServer) {
  const { code, hostToken } = await makeRoom(server);
  const tv = await TestClient.join(server, code, {
    kind: "host",
    token: hostToken,
  });
  const ann = await takeSeat(server, code, "Ann");
  const bo = await takeSeat(server, code, "Bo");
  tv.send({ t: "start" });
  await bo.client.roomWhere(({ status }) => status === "playing");
  return { code, hostToken, tv, ann, bo };
}

/** Both on the road, with Ann to drive. */
async function onRoad(server: RunningServer) {
  const game = await started(server);
  const cities = ["Denver", "Miami"];
  for (const [i, { client }] of [game.ann, game.bo].entries()) {
    client.send({
      t: "action",
      id: `start-${i}`,
      action: { type: "chooseStart", player: `p${i}`, city: cities[i]! },
    });
    await client.next("ack");
  }
  await game.ann.client.roomWhere((room) => room.game!.phase.kind === "turn");
  return game;
}

describe("a whole game", () => {
  it("is played by people and bots, and everyone sees the same", async () => {
    const server = await serve();
    const { code, hostToken } = await makeRoom(server);
    const tv = await TestClient.join(server, code, {
      kind: "host",
      token: hostToken,
    });
    const ann = await takeSeat(server, code, "Ann");
    const bo = await takeSeat(server, code, "Bo");
    tv.send({ t: "addBot" });
    tv.send({ t: "start" });
    playSeat(ann.client, "ann");
    playSeat(bo.client, "bo");
    const devices = [tv, ann.client, bo.client];
    await new Promise<void>((resolve) => {
      let over = 0;
      for (const device of devices)
        device.watch(() => {
          if (device.got.at(-1)!.t !== "room") return;
          if (device.room!.status === "over") over++;
          if (over === devices.length) resolve();
        });
    });

    const { table } = server.manager.peek(code)!;
    expectSound(table!.game);
    for (const { room, got } of devices) {
      const { players, ...rest } = room!.game!;
      const real = table!.game;
      expect(rest).toEqual({ ...rest, jobs: real.jobs, owners: real.owners });
      expect(players.map(({ cash }) => cash)).toEqual(
        real.players.map(({ cash }) => cash),
      );
      // Nobody missed or got anything twice.
      const ids = got.flatMap((msg) =>
        msg.t === "room" || msg.t === "welcome" ? msg.log : [],
      );
      expect(new Set(ids.map(({ id }) => id)).size).toBe(ids.length);
      expect(ids.at(-1)).toEqual(table!.log.at(-1));
      expect(got.filter(({ t }) => t === "reject")).toEqual([]);
    }
  }, 60_000);

  it("needs nothing but phones", async () => {
    const store = createMemoryRoomStore();
    const first = await serve({ store });
    const { code, hostToken } = await makePhoneRoom(first);
    expect(hostToken).toBeNull();
    const ann = await takeSeat(first, code, "Ann");
    const bo = await takeSeat(first, code, "Bo");
    bo.client.send({ t: "start" });
    expect((await bo.client.next("reject")).code).toBe("forbidden");
    ann.client.send({ t: "start" });
    await bo.client.roomWhere(({ status }) => status === "playing");
    await first.shutdown();

    const second = await serve({ store });
    const phones = await Promise.all(
      [ann, bo].map(({ token }) =>
        TestClient.join(second, code, { kind: "seat", token }),
      ),
    );
    phones.forEach((phone, i) => playSeat(phone, `phone-${i}`));
    for (const phone of phones) {
      await expect
        .poll(() => phone.room!.status, { timeout: 50_000 })
        .toBe("over");
      expect(phone.room).toMatchObject({ tv: false, hostConnected: false });
      expect(phone.got.filter(({ t }) => t === "reject")).toEqual([]);
    }
    expectSound(second.manager.peek(code)!.table!.game);
  }, 60_000);

  it("goes on after a restart, from what was saved", async () => {
    const store = createMemoryRoomStore();
    const first = await serve({ store });
    const { code, ann, bo } = await onRoad(first);
    const plan = way("Denver", "Kansas City");
    ann.client.send({
      t: "route",
      id: "a",
      plan: { from: "Denver", steps: plan },
      auto: true,
    });
    await ann.client.next("ack");
    const before = ann.client.room!;
    await first.shutdown();
    expect((await ann.client.next("bye")).reason).toBe("restarting");
    expect(await ann.client.closed).toBe(1012);
    expect(await bo.client.closed).toBe(1012);

    const second = await serve({ store });
    const again = await TestClient.join(second, code, {
      kind: "seat",
      token: ann.token,
    });
    expect(again.room!.game).toEqual(before.game);
    expect(again.room!.you).toEqual(before.you);
    again.send({ t: "route", id: "b", going: true });
    await again.roomWhere(({ you }) => you!.plan.length < plan.length);
  });
});

describe("the connection", () => {
  it("hands a seat to the newest device with its secret", async () => {
    const server = await serve();
    const { code, ann, tv } = await started(server);
    const before = tv.got.length;
    const auth = { kind: "seat", token: ann.token } as const;
    const tablet = await TestClient.join(server, code, auth);
    expect(tablet.room!.you!.seat).toBe(0);
    expect((await ann.client.next("bye")).reason).toBe("superseded");
    await ann.client.closed;
    await tablet.close();
    // For the others, the seat was never empty in between.
    let last = await tv.next("presence");
    while (last !== tv.got.at(-1) || last.seats[0])
      last = await tv.next("presence");
    const seen = tv.got
      .slice(before)
      .flatMap((msg) => (msg.t === "presence" ? [msg.seats[0]] : []));
    expect(seen).toEqual([true, false]);
  });

  it("gives a seat to whoever has its code, and turns the old one out", async () => {
    const server = await serve();
    const { code, ann } = await started(server);
    const { rejoinCode } = ann.client.room!.you!;
    const phone = await TestClient.join(server, code);
    phone.send({ t: "reclaimSeat", rejoinCode });
    const { token } = await phone.next("credentials");
    expect((await phone.next("welcome")).room.you!.seat).toBe(0);
    expect((await ann.client.next("bye")).reason).toBe("revoked");

    const late = await TestClient.open(server);
    late.hello(code, { kind: "seat", token: ann.token });
    expect((await late.next("reject")).code).toBe("bad_token");
    late.hello(code, { kind: "seat", token });
    await late.next("welcome");
  });

  it("does not let anyone try every code", async () => {
    const server = await serve();
    const { code, ann } = await started(server);
    const guess = await TestClient.join(server, code);
    for (let i = 0; i < WRONG_CODES; i++) {
      guess.send({ t: "reclaimSeat", rejoinCode: "nope" });
      expect((await guess.next("reject")).code).toBe("bad_code");
    }
    // Not even on another connection, or with the right one.
    const other = await TestClient.join(server, code);
    const { rejoinCode } = ann.client.room!.you!;
    other.send({ t: "reclaimSeat", rejoinCode });
    expect((await other.next("reject")).code).toBe("rate_limited");
  });

  it("shows seat codes to everyone who plays if there is no host", async () => {
    const server = await serve();
    const { code } = await makePhoneRoom(server);
    const ann = await takeSeat(server, code, "Ann");
    const bo = await takeSeat(server, code, "Bo");
    bo.client.send({ t: "revealCodes" });
    expect((await bo.client.next("codes")).codes).toEqual(
      [ann, bo].map(({ client }) => client.room!.you!.rejoinCode),
    );
    const guest = await TestClient.join(server, code);
    guest.send({ t: "revealCodes" });
    expect((await guest.next("reject")).code).toBe("forbidden");
  });

  it("shows seat codes to the host alone", async () => {
    const server = await serve();
    const { tv, ann, bo } = await started(server);
    tv.send({ t: "revealCodes" });
    expect((await tv.next("codes")).codes).toEqual(
      [ann, bo].map(({ client }) => client.room!.you!.rejoinCode),
    );
    ann.client.send({ t: "revealCodes" });
    expect((await ann.client.next("reject")).code).toBe("forbidden");
  });

  it("lets a bot stand in once someone has been gone for a while", async () => {
    let skipped = 0;
    const clock: Clock = { ...realClock, now: () => Date.now() + skipped };
    const server = await serve({ clock });
    const { code, ann, bo } = await onRoad(server);
    await ann.client.close();
    await bo.client.roomWhere(({ seats }) => seats.length === 2);
    const standIn = { t: "standIn", seat: 0, on: true } as const;
    bo.client.send(standIn);
    expect((await bo.client.next("reject")).code).toBe("too_soon");
    skipped = STAND_IN_GRACE_MS;
    bo.client.send(standIn);
    // The bot plays the turn, and then it is up to Bo.
    await bo.client.roomWhere(({ game }) => game!.current === 1);

    const back = await TestClient.join(server, code, {
      kind: "seat",
      token: ann.token,
    });
    expect(back.room!.seats[0]!.standIn).toBe(true);
    back.send({ t: "standIn", seat: 0, on: false });
    await back.roomWhere(({ seats }) => !seats[0]!.standIn);
  });

  it("says no to rooms, versions and messages that make no sense", async () => {
    const server = await serve({ helloTimeoutMs: 200 });
    const client = await TestClient.open(server);
    client.send({ t: "start" });
    expect((await client.next("reject")).code).toBe("bad_message");
    client.hello("ZZZZ", { kind: "view" });
    expect((await client.next("reject")).code).toBe("no_room");
    client.ws.send('{"t":"action","id":"odd","action":{"type":"fly"}}');
    expect(await client.next("reject")).toMatchObject({
      code: "bad_message",
      id: "odd",
    });
    client.ws.send("?");
    expect((await client.next("reject")).code).toBe("bad_message");
    client.ws.send(Buffer.from([1, 2, 3]));
    expect((await client.next("reject")).code).toBe("bad_message");
    client.hello("ZZZZ", { kind: "view" }, PROTOCOL_VERSION + 1);
    expect((await client.next("reject")).code).toBe("proto_mismatch");
    expect(await client.closed).toBe(4002);

    const silent = await TestClient.open(server);
    expect(await silent.closed).toBe(4008);
    const wrong = new WebSocket(`ws://localhost:${server.port}/elsewhere`);
    await new Promise((resolve) => (wrong.onerror = resolve));
  });

  it("drops a connection that has gone quiet", async () => {
    const server = await serve({ heartbeatMs: 20, idleMs: 60 });
    const { code } = await makeRoom(server);
    const quiet = await TestClient.join(server, code);
    const lively = await TestClient.join(server, code);
    quiet.ws.pause();
    await lively.next("presence");
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(lively.ws.readyState).toBe(lively.ws.OPEN);
    quiet.ws.resume();
    await quiet.closed;
  });
});

describe("stopping", () => {
  it("does not wait for a device that lost its signal", async () => {
    const server = await serve({ forceCloseMs: 100 });
    const { ann } = await started(server);
    // It no longer reads anything, so it never answers the close.
    ann.client.ws.pause();
    const before = performance.now();
    await server.shutdown();
    expect(performance.now() - before).toBeLessThan(2_000);
  });
});

describe("over HTTP", () => {
  it("makes rooms and says what they are like", async () => {
    const server = await serve();
    const at = (path: string) => `http://localhost:${server.port}${path}`;
    const { code } = await makeRoom(server);
    const info = await fetch(at(`/api/rooms/${code.toLowerCase()}`));
    expect(await info.json()).toEqual({ code, status: "lobby", seats: 0 });
    expect((await fetch(at("/api/rooms/ZZZZ"))).status).toBe(404);
    expect((await fetch(at("/api/rooms/toolong"))).status).toBe(404);
    expect((await fetch(at("/api/nothing"))).status).toBe(404);
    expect(await (await fetch(at("/healthz"))).text()).toBe("ok");
    expect((await fetch(at("/"))).status).toBe(404);
  });

  it("serves the app at its own addresses, and never caches the page", async () => {
    const distDir = await mkdtemp(join(tmpdir(), "interline-"));
    await writeFile(join(distDir, "index.html"), "<title>Interline</title>");
    await writeFile(join(distDir, "sw.js"), "//");
    await mkdir(join(distDir, "assets"));
    await writeFile(join(distDir, "assets", "app-1.js"), "//");
    const server = await serve({ distDir });
    const get = async (path: string) => {
      const response = await fetch(`http://localhost:${server.port}${path}`);
      const cached = response.headers.get("cache-control");
      return [response.status, cached, await response.text()];
    };
    const page = [200, "no-cache", "<title>Interline</title>"];
    expect(await get("/")).toEqual(page);
    expect(await get("/r/ABCD")).toEqual(page);
    expect(await get("/tv/ABCD")).toEqual(page);
    expect(await get("/sw.js")).toEqual([200, "no-cache", "//"]);
    expect((await get("/assets/app-1.js"))[1]).toContain("immutable");
    const [status, cached] = await get("/assets/old-1.js");
    expect([status, cached]).toEqual([404, null]);
    await rm(distDir, { recursive: true });
  });
});
