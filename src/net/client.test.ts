import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inTurn } from "../engine/testUtils.ts";
import type { GameState } from "../engine/index.ts";
import {
  backoff,
  BACKOFF_MAX_MS,
  MAX_BACKLOG,
  RoomSocket,
  type CloseReason,
  type SocketState,
} from "./client.ts";
import {
  CLIENT_SILENCE_MS,
  PROTOCOL_VERSION,
  type Auth,
  type RoomView,
  type ServerMsg,
} from "./protocol.ts";
import { fakeSockets, lobby } from "./testing.ts";

const welcome = (edit: Partial<Extract<ServerMsg, { t: "welcome" }>> = {}) => ({
  t: "welcome" as const,
  proto: PROTOCOL_VERSION,
  buildId: "one",
  role: "view" as const,
  room: lobby(),
  log: [],
  ...edit,
});

function setup(buildId = "one") {
  const sockets = fakeSockets();
  const got: ServerMsg[] = [];
  const states: [SocketState, CloseReason | null][] = [];
  const page = Object.assign(new EventTarget(), {
    visibilityState: "visible",
  });
  const win = new EventTarget();
  const outdated = vi.fn<() => void>();
  let auth: Auth = { kind: "seat", token: "secret" };
  const socket = new RoomSocket({
    code: "ABCD",
    open: sockets.open,
    auth: () => auth,
    onMessage: (msg) => got.push(msg),
    onState: (state, reason) => states.push([state, reason]),
    onOutdated: outdated,
    buildId,
    window: win,
    document: page,
    random: () => 0.5,
  });
  return {
    socket,
    sockets,
    got,
    page,
    outdated,
    use: (next: Auth) => (auth = next),
    state: () => states.at(-1)!,
    /** The network or the page changed. */
    fire: (type: string) => win.dispatchEvent(new Event(type)),
    show: (visible: boolean) => {
      page.visibilityState = visible ? "visible" : "hidden";
      page.dispatchEvent(new Event("visibilitychange"));
    },
  };
}
function connected(buildId?: string) {
  const all = setup(buildId);
  all.socket.start();
  all.sockets.last.open();
  all.sockets.last.give(welcome());
  return all;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("connecting", () => {
  it("says hello, and can send once it is welcome", () => {
    const { socket, sockets, got, state } = setup();
    socket.start();
    expect(state()).toEqual(["connecting", null]);
    sockets.last.open();
    expect(sockets.last.sent).toEqual([
      {
        t: "hello",
        proto: PROTOCOL_VERSION,
        buildId: "one",
        code: "ABCD",
        auth: { kind: "seat", token: "secret" },
      },
    ]);
    expect(socket.send({ t: "addBot" })).toBe(false);
    sockets.last.give(welcome());
    expect(state()).toEqual(["open", null]);
    expect(got.map(({ t }) => t)).toEqual(["welcome"]);
    expect(socket.send({ t: "addBot" })).toBe(true);
  });

  it("waits longer after every failure, until it works again", () => {
    const { sockets, state } = connected();
    const waits: number[] = [];
    for (let i = 0; i < 7; i++) {
      const count = sockets.all.length;
      const from = Date.now();
      sockets.last.fail();
      expect(state()).toEqual(["reconnecting", null]);
      while (sockets.all.length === count) vi.advanceTimersByTime(100);
      waits.push(Date.now() - from);
    }
    expect(waits).toEqual([500, 1000, 2000, 4000, 8000, 10_000, 10_000]);
    sockets.last.open();
    sockets.last.give(welcome());
    const count = sockets.all.length;
    sockets.last.fail();
    vi.advanceTimersByTime(500);
    expect(sockets.all).toHaveLength(count + 1);
    expect(backoff(0, 0)).toBeLessThan(backoff(0, 1));
    expect(backoff(20, 1)).toBe(BACKOFF_MAX_MS);
  });

  it("gives up on sockets that never answer, or stop answering", () => {
    const silent = setup();
    silent.socket.start();
    vi.advanceTimersByTime(10_500);
    expect(silent.sockets.all).toHaveLength(2);

    const { sockets, state } = connected();
    vi.advanceTimersByTime(10_000);
    expect(sockets.last.of("ping")).toHaveLength(1);
    sockets.last.give({ t: "pong", n: 1 });
    vi.advanceTimersByTime(CLIENT_SILENCE_MS - 1000);
    expect(state()[0]).toBe("open");
    vi.advanceTimersByTime(2000);
    expect(sockets.all).toHaveLength(2);
  });

  it("does not wait when the network or the page is back", () => {
    const { sockets, fire, show } = connected();
    sockets.last.fail();
    fire("online");
    expect(sockets.all).toHaveLength(2);
    sockets.last.fail();
    show(false);
    expect(sockets.all).toHaveLength(2);
    show(true);
    expect(sockets.all).toHaveLength(3);
  });

  it("checks a socket that was quiet while the page was away", () => {
    const { sockets, show, fire } = connected();
    show(true);
    expect(sockets.last.of("ping")).toHaveLength(0);
    // Timers do not run on a locked phone, but time goes by.
    vi.setSystemTime(Date.now() + 6000);
    show(true);
    expect(sockets.last.of("ping")).toHaveLength(1);
    sockets.last.give({ t: "pong", n: 1 });
    vi.advanceTimersByTime(3000);
    expect(sockets.all).toHaveLength(1);
    fire("offline");
    vi.advanceTimersByTime(2000);
    expect(sockets.all).toHaveLength(2);
  });

  it("stops for good, and can be started again", () => {
    const { socket, sockets, fire } = connected();
    socket.stop();
    fire("online");
    vi.advanceTimersByTime(60_000);
    expect(sockets.all).toHaveLength(1);
    socket.start();
    expect(sockets.all).toHaveLength(2);
  });
});

describe("being turned away", () => {
  it("comes back at once after a restart", () => {
    const { sockets } = connected();
    sockets.last.give({ t: "bye", reason: "restarting" });
    vi.advanceTimersByTime(300);
    expect(sockets.all).toHaveLength(2);
  });

  it("leaves the place to another tab, until asked", () => {
    const { socket, sockets, state, fire } = connected();
    sockets.last.give({ t: "bye", reason: "superseded" });
    expect(state()).toEqual(["closed", "superseded"]);
    fire("online");
    vi.advanceTimersByTime(60_000);
    expect(sockets.all).toHaveLength(1);
    socket.start();
    expect(sockets.all).toHaveLength(2);
  });

  it("comes back as whatever it is now, once its secret is gone", () => {
    const { sockets, use } = connected();
    use({ kind: "view" });
    sockets.last.give({ t: "bye", reason: "revoked" });
    vi.advanceTimersByTime(0);
    sockets.last.open();
    expect(sockets.last.of("hello")[0]!.auth).toEqual({ kind: "view" });
    sockets.last.give({ t: "reject", code: "bad_token", message: "" });
    vi.advanceTimersByTime(1000);
    expect(sockets.all).toHaveLength(3);
  });

  it("stays away from a room that is not there", () => {
    const { socket, sockets, state } = setup();
    socket.start();
    sockets.last.open();
    sockets.last.give({ t: "reject", code: "no_room", message: "" });
    expect(state()).toEqual(["closed", "no_room"]);
    vi.advanceTimersByTime(60_000);
    expect(sockets.all).toHaveLength(1);
  });

  it("notices another version of the app on the server", () => {
    const { sockets, outdated } = connected();
    expect(outdated).not.toHaveBeenCalled();
    sockets.last.give(welcome({ buildId: "dev" }));
    expect(outdated).not.toHaveBeenCalled();
    sockets.last.give(welcome({ buildId: "two" }));
    expect(outdated).toHaveBeenCalledTimes(1);

    const dev = connected("dev");
    expect(dev.outdated).not.toHaveBeenCalled();
    dev.sockets.last.fail();
    vi.advanceTimersByTime(500);
    dev.sockets.last.open();
    const code = "proto_mismatch";
    dev.sockets.last.give({ t: "reject", code, message: "" });
    expect(dev.state()).toEqual(["closed", code]);
    expect(dev.outdated).toHaveBeenCalledTimes(1);
  });
});

describe("handing on what it hears", () => {
  const game = inTurn(["Denver", "Miami"]);
  const onDay = (day: number): GameState => ({ ...game, day });
  const room = (rev: number, state: GameState): ServerMsg => ({
    t: "room",
    room: lobby({ rev, status: "playing", game: state }),
    log: [{ id: rev, day: 0, event: { kind: "soldOut" } }],
  });
  const roomsOf = (got: ServerMsg[]): RoomView[] =>
    got.flatMap((msg) => (msg.t === "room" ? msg.room : []));

  it("leaves time between changes of the game, and keeps the order", () => {
    const { sockets, got } = connected();
    sockets.last.give(room(2, onDay(2)));
    sockets.last.give(room(3, onDay(3)));
    sockets.last.give({ t: "ack", id: "a" });
    sockets.last.give(room(4, onDay(4)));
    const heard = () =>
      got.map((msg) => (msg.t === "room" ? msg.room.rev : msg.t));
    expect(heard()).toEqual(["welcome", 2]);
    vi.advanceTimersByTime(60);
    expect(heard()).toEqual(["welcome", 2, 3, "ack"]);
    vi.advanceTimersByTime(60);
    expect(heard()).toEqual(["welcome", 2, 3, "ack", 4]);
  });

  it("uses the same game object while the game is the same", () => {
    const { sockets, got } = connected();
    sockets.last.give(room(2, onDay(2)));
    sockets.last.give(room(3, onDay(2)));
    const [first, second] = roomsOf(got);
    expect(second!.rev).toBe(3);
    expect(second!.game).toBe(first!.game);
  });

  it("skips ahead when it is far behind, without losing any of the log", () => {
    const { sockets, got } = connected();
    const last = MAX_BACKLOG + 5;
    for (let rev = 2; rev <= last; rev++)
      sockets.last.give(room(rev, onDay(rev)));
    vi.advanceTimersByTime(2000);
    const rooms = roomsOf(got);
    expect(rooms.length).toBeLessThan(MAX_BACKLOG);
    expect(rooms.at(-1)!.rev).toBe(last);
    const ids = got.flatMap((msg) =>
      msg.t === "room" ? msg.log.map(({ id }) => id) : [],
    );
    expect(ids).toEqual(Array.from({ length: last - 1 }, (_, i) => i + 2));
  });

  it("drops rooms that wait when a welcome comes, but no answers", () => {
    const { sockets, got } = connected();
    sockets.last.give(room(2, onDay(2)));
    sockets.last.give(room(3, onDay(3)));
    sockets.last.give({ t: "ack", id: "a" });
    sockets.last.give(welcome());
    vi.advanceTimersByTime(1000);
    expect(got.map(({ t }) => t)).toEqual([
      "welcome",
      "room",
      "ack",
      "welcome",
    ]);
  });
});
