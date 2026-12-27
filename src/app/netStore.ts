import { createStore, type StoreApi } from "zustand/vanilla";
import {
  RoomSocket,
  type CloseReason,
  type RoomSocketOptions,
  type SocketState,
} from "../net/client.ts";
import {
  NEW_ROOM_PATH,
  type Auth,
  type ClientMsg,
  type CreateRoomResponse,
  type Role,
  type RoomView,
  type ServerMsg,
} from "../net/protocol.ts";
import {
  navigate,
  parseRoute,
  sameRoute,
  type HistoryLike,
  type NetRoute,
  type OnlineRoute,
} from "../net/route.ts";
import { createSessionStore, type SessionRole } from "../net/session.ts";
import { createOnlineGame } from "./onlineGame.ts";
import type { Play } from "./shown.ts";

/** Which room this device is in, as what, and how the connection is. */
export type NetStore = {
  route: NetRoute;
  connection: SocketState;
  /** Why it stays closed. */
  closed: CloseReason | null;
  role: Role | null;
  /** Stays on the screen while the connection is lost. */
  room: RoomView | null;
  /** When each seat's person was found gone, by seat. */
  awaySince: Record<number, number>;
  /** Why something just asked for did not happen. */
  error: string | null;
  /** By seat, once this device has asked to see them. */
  codes: (string | null)[] | null;
  /** The last room this device was in. */
  last: OnlineRoute | null;

  /** Makes a room, with this device as its big screen, or without one and with
   * this device as the first phone. */
  host: (as: "tv" | "phones") => Promise<void>;
  open: (route: NetRoute) => void;
  leave: () => void;
  /** Connects again after the connection was closed for a reason. */
  resume: () => void;
  forgetLast: () => void;
  send: (msg: ClientMsg) => void;
  clearError: () => void;
};

export type NetOptions = Pick<
  RoomSocketOptions,
  "open" | "onOutdated" | "buildId" | "document" | "random"
> & {
  window: RoomSocketOptions["window"];
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  storage: Storage;
  history: HistoryLike;
  path: () => string;
  newId: () => string;
};

const OUTSIDE = {
  connection: "idle",
  closed: null,
  role: null,
  room: null,
  awaySince: {},
  error: null,
  codes: null,
} satisfies Partial<NetStore>;

const roleOf = (route: OnlineRoute): SessionRole =>
  route.kind === "tv" ? "host" : "seat";

export function createNet(options: NetOptions): {
  store: StoreApi<NetStore>;
  /** The game of the room. */
  game: StoreApi<Play>;
  /** Goes to the room in the address, and follows the browser's buttons. */
  start: () => void;
} {
  const { fetch, history, path } = options;
  const sessions = createSessionStore({
    storage: options.storage,
    now: Date.now,
  });
  let socket: RoomSocket | null = null;

  const online = createOnlineGame({
    send: (msg) => socket?.send(msg) ?? false,
    newId: options.newId,
    leave: () => store.getState().leave(),
  });

  const store = createStore<NetStore>((set, get) => ({
    route: { kind: "local" },
    ...OUTSIDE,
    last: sessions.last(),

    host: async (as) => {
      set({ error: null });
      try {
        const response = await fetch(NEW_ROOM_PATH[as], { method: "POST" });
        if (response.status === 429)
          return set({
            error: "Too many new rooms were made. Try again in ten minutes.",
          });
        if (!response.ok) throw new Error(response.statusText);
        const { code, hostToken } =
          (await response.json()) as CreateRoomResponse;
        if (hostToken === null) return get().open({ kind: "seat", code });
        sessions.setToken(code, "host", hostToken);
        get().open({ kind: "tv", code });
      } catch {
        set({ error: "The server cannot be reached. Try again in a moment." });
      }
    },
    open: (route) => {
      const before = get();
      const here = sameRoute(route, parseRoute(path()));
      navigate(route, { history, pathname: path() }, here);
      if (sameRoute(route, before.route)) return;
      disconnect();
      online.reset();
      set({ route, ...OUTSIDE });
      if (route.kind === "local") return;
      sessions.setLast(route);
      set({ last: route });
      connect(route);
    },
    leave: () => get().open({ kind: "local" }),
    resume: () => socket?.start(),
    forgetLast: () => {
      sessions.setLast(null);
      set({ last: null });
    },
    send: (msg) => {
      if (!socket?.send(msg))
        set({ error: "Not connected. Try again in a moment." });
    },
    clearError: () => set({ error: null }),
  }));
  const { getState: get, setState: set } = store;

  /** Whose place this device has in the room, going by its address. */
  function auth(): Auth {
    const { route } = get();
    if (route.kind === "local") return { kind: "view" };
    const role = roleOf(route);
    const token = sessions.token(route.code, role);
    return token === null ? { kind: "view" } : { kind: role, token };
  }

  function disconnect(): void {
    const old = socket;
    socket = null;
    old?.stop();
  }

  function connect(route: OnlineRoute): void {
    const { open, onOutdated, buildId, document, random, window } = options;
    const mine: RoomSocket = new RoomSocket({
      code: route.code,
      open,
      auth,
      onMessage: (msg) => {
        if (socket === mine) receive(route.code, msg);
      },
      onState: (connection, closed) => {
        if (socket === mine) set({ connection, closed });
      },
      onOutdated,
      buildId,
      window,
      document,
      random,
    });
    socket = mine;
    mine.start();
  }

  /** Keeps when each person was first found gone. */
  function awayIn(room: RoomView): Record<number, number> {
    const { awaySince } = get();
    const away: Record<number, number> = {};
    room.seats.forEach(({ connected }, seat) => {
      if (!connected) away[seat] = awaySince[seat] ?? Date.now();
    });
    return away;
  }
  const show = (room: RoomView): void => set({ room, awaySince: awayIn(room) });

  /** The address says which place a device has, so a reload keeps it. */
  function takeRole(code: string, role: SessionRole, token: string): void {
    sessions.setToken(code, role, token);
    const route: OnlineRoute = { kind: role === "host" ? "tv" : "seat", code };
    if (sameRoute(route, get().route)) return;
    navigate(route, { history, pathname: path() }, true);
    sessions.setLast(route);
    set({ route, last: route });
  }

  function forget(code: string): void {
    sessions.forget(code);
    set({ last: sessions.last() });
  }

  function receive(code: string, msg: ServerMsg): void {
    switch (msg.t) {
      case "welcome":
        set({ role: msg.role, codes: null });
        show(msg.room);
        return online.receive(msg.room, msg.log, true);
      case "room":
        show(msg.room);
        return online.receive(msg.room, msg.log, false);
      case "credentials":
        return takeRole(code, msg.role, msg.token);
      case "presence": {
        const { room } = get();
        if (!room) return;
        const { hostConnected } = msg;
        const seats = room.seats.map((seat, i) => ({
          ...seat,
          connected: msg.seats[i] ?? seat.connected,
        }));
        return show({ ...room, seats, hostConnected });
      }
      case "ack":
        return online.accepted(msg.id);
      case "notice":
        return online.notify(msg.message);
      case "codes":
        return set({ codes: msg.codes });
      case "reject":
        if (msg.id !== undefined) return online.refused(msg.id, msg.message);
        if (msg.code === "no_room") return forget(code);
        if (msg.code === "bad_token") return dropToken(code);
        // The screen says what to do.
        if (msg.code === "proto_mismatch") return;
        return set({ error: msg.message });
      case "bye":
        if (msg.reason === "revoked") dropToken(code);
    }
  }

  function dropToken(code: string): void {
    const { route } = get();
    if (route.kind !== "local") sessions.dropToken(code, roleOf(route));
  }

  /** Stops offering a room the server no longer has. */
  async function checkLast(): Promise<void> {
    const { last } = get();
    if (!last) return;
    try {
      const { status } = await fetch(`/api/rooms/${last.code}`);
      if (status === 404) forget(last.code);
    } catch {
      // It may be there again later.
    }
  }

  return {
    store,
    game: online.store,
    start: () => {
      const follow = (): void => get().open(parseRoute(path()));
      options.window.addEventListener("popstate", follow);
      follow();
      if (get().route.kind === "local") void checkLast();
    },
  };
}
