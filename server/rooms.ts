import { createHash, randomBytes, randomInt } from "node:crypto";
import type { LogEntry } from "../src/app/save.ts";
import { randomDigits, randomRoomCode } from "../src/net/codes.ts";
import {
  PROTOCOL_VERSION,
  type Auth,
  type ByeReason,
  type CreateRoomResponse,
  type RejectCode,
  type RoomInfoResponse,
  type ServerMsg,
} from "../src/net/protocol.ts";
import {
  DEFAULT_ROOM_TTL_MS,
  IDLE_EVICT_MS,
  NEW_ROOMS,
  NEW_ROOMS_MS,
  SWEEP_INTERVAL_MS,
  WRONG_CODES,
  WRONG_CODES_MS,
} from "./config.ts";
import {
  createRoom,
  hasTv,
  reduceRoom,
  statusOf,
  type RoomCmd,
  type RoomCtx,
  type RoomResult,
} from "./room.ts";
import type { RoomData } from "./roomTypes.ts";
import { roomViewFor, type Presence, type Viewer } from "./roomView.ts";
import { Scheduler, type Clock } from "./scheduler.ts";
import type { RoomStore } from "./store/types.ts";

const CREATE_ATTEMPTS = 20;
const SAVE_RETRY_MS = 2_000;

export type Random = {
  /** 0 <= value < 1. */
  float: () => number;
  /** For a game. */
  seed: () => number;
  /** A secret nobody can guess. */
  token: () => string;
};
export const SECURE: Random = {
  float: () => randomInt(2 ** 47) / 2 ** 47,
  seed: () => randomInt(2 ** 32),
  token: () => randomBytes(18).toString("base64url"),
};

export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

/** A connected device. */
export type RoomClient = {
  send: (msg: ServerMsg) => void;
  /** Says why, and closes the connection. */
  bye: (reason: ByeReason) => void;
};

type Session = {
  live: LiveRoom;
  /** Of the secret it came with. Null for one that just looks on. */
  hash: string | null;
  /** What it was last welcomed as. */
  told: Viewer | null;
  /** The last entry of the log it has. */
  logged: number;
};

/** A room in memory. */
type LiveRoom = {
  room: RoomData;
  clients: Set<RoomClient>;
  /** When each secret was last in use, by its hash. */
  leftAt: Map<string, number>;
  loadedAt: number;
  lastActive: number;
  /** When wrong codes were typed in. */
  wrongCodes: number[];
  saving: Promise<void> | null;
  unsaved: boolean;
  retry: unknown;
};

type Refusal = { code: RejectCode; message: string };
const RESTARTING: Refusal = {
  code: "unavailable",
  message: "The server is restarting",
};

/** Thrown for a new room when there were too many. */
export class TooManyRoomsError extends Error {}
/** Thrown for a new room while the server shuts down. */
export class ShuttingDownError extends Error {}

function viewerOf(room: RoomData, hash: string | null): Viewer {
  if (hash === null) return { kind: "view" };
  if (hash === room.hostTokenHash) return { kind: "host" };
  const seat = room.seats.findIndex(({ tokenHash }) => tokenHash === hash);
  return seat < 0 ? { kind: "view" } : { kind: "seat", seat };
}

const sameViewer = (a: Viewer, b: Viewer | null): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

const logAfter = ({ table }: RoomData, id: number): LogEntry[] =>
  table?.log.filter((entry) => entry.id > id) ?? [];

/** Every room, who is connected to it, and when it is saved. */
export class RoomManager {
  readonly scheduler: Scheduler;
  private readonly store: RoomStore;
  private readonly clock: Clock;
  private readonly random: Random;
  private readonly buildId: string;
  private readonly roomTtlMs: number;
  private readonly rooms = new Map<string, LiveRoom>();
  private readonly loading = new Map<string, Promise<LiveRoom | null>>();
  /** Codes of rooms being made. */
  private readonly reserved = new Set<string>();
  /** When rooms were made lately. */
  private made: number[] = [];
  private readonly sessions = new Map<RoomClient, Session>();
  private sweepTimer: unknown;
  private closing: Promise<void> | null = null;

  constructor(options: {
    store: RoomStore;
    clock: Clock;
    random?: Random;
    buildId?: string;
    roomTtlMs?: number;
    /** Multiplies the pauses between automatic steps. Tests use 0. */
    pauseScale?: number;
  }) {
    this.store = options.store;
    this.clock = options.clock;
    this.random = options.random ?? SECURE;
    this.buildId = options.buildId ?? "dev";
    this.roomTtlMs = options.roomTtlMs ?? DEFAULT_ROOM_TTL_MS;
    this.scheduler = new Scheduler({
      clock: options.clock,
      step: (code) => this.step(code),
      scale: options.pauseScale,
    });
  }

  get shuttingDown(): boolean {
    return this.closing !== null;
  }

  /** From memory, or else from the store. */
  private async live(code: string): Promise<LiveRoom | null> {
    const here = this.rooms.get(code) ?? this.loading.get(code);
    if (here) return here;
    const loading = this.store.load(code).then((room) => {
      if (!room || this.shuttingDown) return null;
      const live = this.open(room);
      this.scheduler.arm(room);
      return live;
    });
    this.loading.set(code, loading);
    try {
      return await loading;
    } finally {
      this.loading.delete(code);
    }
  }

  private open(room: RoomData): LiveRoom {
    const now = this.clock.now();
    const live: LiveRoom = {
      room,
      clients: new Set(),
      leftAt: new Map(),
      loadedAt: now,
      lastActive: now,
      wrongCodes: [],
      saving: null,
      unsaved: false,
      retry: null,
    };
    this.rooms.set(room.code, live);
    return live;
  }

  async create(tv = true): Promise<CreateRoomResponse> {
    const now = this.clock.now();
    this.made = this.made.filter((at) => at > now - NEW_ROOMS_MS);
    if (this.made.length >= NEW_ROOMS) throw new TooManyRoomsError();
    this.made.push(now);
    for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt++) {
      if (this.shuttingDown) throw new ShuttingDownError();
      const code = randomRoomCode(this.random.float);
      if (this.rooms.has(code) || this.reserved.has(code)) continue;
      this.reserved.add(code);
      try {
        if (await this.store.load(code)) continue;
        const { room, hostToken } = createRoom(code, this.ctx(null), tv);
        await this.store.save(room);
        if (this.shuttingDown) throw new ShuttingDownError();
        this.open(room);
        return { code, hostToken };
      } finally {
        this.reserved.delete(code);
      }
    }
    throw new Error("No free room code was found");
  }

  async info(code: string): Promise<RoomInfoResponse | null> {
    const room =
      this.rooms.get(code)?.room ?? (await this.store.load(code)) ?? null;
    return room && { code, status: statusOf(room), seats: room.seats.length };
  }

  /** The room as it is now, if it is in memory. */
  peek(code: string): RoomData | null {
    return this.rooms.get(code)?.room ?? null;
  }

  private ctx(live: LiveRoom | null): RoomCtx {
    const now = this.clock.now();
    const { float, seed, token } = this.random;
    return {
      now,
      random: float,
      newToken: token,
      newRejoinCode: (digits) => randomDigits(digits, float),
      newSeed: seed,
      hash: hashToken,
      awayFor: (seat) => {
        const hash = live?.room.seats[seat]?.tokenHash;
        if (!live || !hash || this.presenceIn(live).seats[seat]) return null;
        return now - (live.leftAt.get(hash) ?? live.loadedAt);
      },
    };
  }

  private *sessionsIn(live: LiveRoom): Generator<[RoomClient, Session]> {
    // Copied, as answering one can disconnect another.
    for (const client of [...live.clients]) {
      const session = this.sessions.get(client);
      if (session) yield [client, session];
    }
  }

  private presenceIn(live: LiveRoom): Presence {
    const seats = live.room.seats.map(({ bot }) => bot !== null);
    let hostConnected = false;
    for (const [, { hash }] of this.sessionsIn(live)) {
      const viewer = viewerOf(live.room, hash);
      if (viewer.kind === "seat") seats[viewer.seat] = true;
      if (viewer.kind === "host") hostConnected = true;
    }
    return { seats, hostConnected };
  }

  /** Connects a device to a room. Null if that worked. */
  async attach(
    code: string,
    client: RoomClient,
    auth: Auth,
  ): Promise<Refusal | null> {
    let live: LiveRoom | null;
    try {
      live = this.shuttingDown ? null : await this.live(code);
    } catch (error) {
      console.error(`[${code}] could not be loaded`, error);
      return { code: "unavailable", message: "The room could not be loaded" };
    }
    if (this.shuttingDown) return RESTARTING;
    if (!live) return { code: "no_room", message: "There is no such room" };
    const hash = auth.kind === "view" ? null : hashToken(auth.token);
    if (viewerOf(live.room, hash).kind !== auth.kind)
      return { code: "bad_token", message: "This device lost its place" };

    if (hash !== null) this.disconnect(live, hash, "superseded");
    live.clients.add(client);
    this.sessions.set(client, { live, hash, told: null, logged: -1 });
    this.broadcastPresence(live);
    return null;
  }

  /** Forgets a device, without telling the others. */
  private drop(client: RoomClient): Session | undefined {
    const session = this.sessions.get(client);
    this.sessions.delete(client);
    session?.live.clients.delete(client);
    return session;
  }

  /** Every device using this secret, but not `except`. */
  private disconnect(
    live: LiveRoom,
    hash: string,
    reason: ByeReason,
    except?: RoomClient,
  ): void {
    for (const [client, session] of this.sessionsIn(live)) {
      if (client === except || session.hash !== hash) continue;
      this.drop(client);
      client.bye(reason);
    }
  }

  detach(client: RoomClient): void {
    const session = this.drop(client);
    if (!session) return;
    const { live, hash } = session;
    live.lastActive = this.clock.now();
    if (hash !== null) live.leftAt.set(hash, this.clock.now());
    this.broadcastPresence(live);
  }

  command(client: RoomClient, cmd: RoomCmd): void {
    const refuse = ({ code, message }: Refusal): void =>
      client.send({
        t: "reject",
        ...("id" in cmd && { id: cmd.id }),
        code,
        message,
      });
    const session = this.sessions.get(client);
    if (!session)
      return refuse({ code: "bad_message", message: "Say hello first" });
    if (this.shuttingDown) return refuse(RESTARTING);

    const { live, hash } = session;
    if (cmd.t === "reclaimSeat" || cmd.t === "reclaimHost") {
      const since = this.clock.now() - WRONG_CODES_MS;
      live.wrongCodes = live.wrongCodes.filter((at) => at > since);
      if (live.wrongCodes.length >= WRONG_CODES)
        return refuse({
          code: "rate_limited",
          message: "Too many wrong codes. Wait ten minutes.",
        });
    }
    const caller = viewerOf(live.room, hash);
    const result = reduceRoom(live.room, caller, cmd, this.ctx(live));
    if (result.ok) return this.accept(live, result, client);
    if (result.code === "bad_code") live.wrongCodes.push(this.clock.now());
    refuse(result);
  }

  private step(code: string): void {
    const live = this.rooms.get(code);
    if (!live || this.shuttingDown) return;
    const system = { kind: "system" } as const;
    const result = reduceRoom(live.room, system, { t: "step" }, this.ctx(live));
    if (result.ok) this.accept(live, result, null);
    else console.error(`[${code}] a step was refused: ${result.message}`);
  }

  private accept(
    live: LiveRoom,
    { room, reply, notice }: Extract<RoomResult, { ok: true }>,
    from: RoomClient | null,
  ): void {
    const changed = room !== live.room;
    live.room = room;
    const session = from && this.sessions.get(from);
    if (session && reply?.t === "credentials") {
      const { role, token, revokes } = reply;
      if (revokes !== null) this.disconnect(live, revokes, "revoked", from);
      session.hash = hashToken(token);
      session.told = null;
      from.send({ t: "credentials", role, token });
    }
    if (changed) {
      live.lastActive = this.clock.now();
      this.save(live);
      this.broadcast(live);
      this.scheduler.arm(room);
    }
    if (reply?.t === "ack") from?.send(reply);
    if (notice)
      for (const [client, { hash }] of this.sessionsIn(live)) {
        const viewer = viewerOf(room, hash);
        if (viewer.kind === "seat" && viewer.seat === notice.seat)
          client.send({ t: "notice", message: notice.message });
      }
  }

  /** For the host's screen. Without one, for everyone who plays. */
  revealCodes(client: RoomClient): void {
    const session = this.sessions.get(client);
    const room = session?.live.room;
    const may = room && (hasTv(room) ? "host" : "seat");
    if (room && viewerOf(room, session.hash).kind === may)
      client.send({
        t: "codes",
        codes: room.seats.map(({ rejoinCode }) => rejoinCode),
      });
    else
      client.send({
        t: "reject",
        code: "forbidden",
        message: "You cannot see the seat codes",
      });
  }

  /** Whoever has a new place gets a welcome instead. */
  private tell(
    live: LiveRoom,
    update: (session: Session, viewer: Viewer, presence: Presence) => ServerMsg,
  ): void {
    const { room } = live;
    const presence = this.presenceIn(live);
    for (const [client, session] of this.sessionsIn(live)) {
      const viewer = viewerOf(room, session.hash);
      if (sameViewer(viewer, session.told)) {
        client.send(update(session, viewer, presence));
        continue;
      }
      const log = statusOf(room) === "incompatible" ? [] : logAfter(room, -1);
      session.told = viewer;
      session.logged = log.at(-1)?.id ?? -1;
      client.send({
        t: "welcome",
        proto: PROTOCOL_VERSION,
        buildId: this.buildId,
        role: viewer.kind,
        room: roomViewFor(room, viewer, presence),
        log,
      });
    }
  }

  private broadcast(live: LiveRoom): void {
    const { room } = live;
    this.tell(live, (session, viewer, presence) => {
      const log = logAfter(room, session.logged);
      session.logged = log.at(-1)?.id ?? session.logged;
      return { t: "room", room: roomViewFor(room, viewer, presence), log };
    });
  }

  private broadcastPresence(live: LiveRoom): void {
    this.tell(live, (_session, _viewer, presence) => ({
      t: "presence",
      ...presence,
    }));
  }

  /** Nobody waits for it. While one save runs, the next waits, and saves only
   * the latest. */
  private save(live: LiveRoom): void {
    live.unsaved = true;
    if (!live.saving && live.retry === null) live.saving = this.saveNow(live);
  }

  private async saveNow(live: LiveRoom): Promise<void> {
    try {
      while (live.unsaved) {
        live.unsaved = false;
        await this.store.save(live.room);
      }
    } catch (error) {
      live.unsaved = true;
      console.error(`[${live.room.code}] could not be saved`, error);
      if (!this.shuttingDown)
        live.retry = this.clock.setTimeout(() => {
          live.retry = null;
          this.save(live);
        }, SAVE_RETRY_MS);
    } finally {
      live.saving = null;
    }
  }

  /** Until everything is stored. What fails is tried once more. */
  async flush(): Promise<void> {
    const all = [...this.rooms.values()];
    await Promise.all(all.map(({ saving }) => saving));
    await Promise.all(
      all.map((live) => {
        this.clock.clearTimeout(live.retry);
        live.retry = null;
        return live.unsaved ? this.saveNow(live) : null;
      }),
    );
  }

  /** Every hour. */
  startSweeping(): void {
    this.sweepTimer = this.clock.setTimeout(() => {
      this.startSweeping();
      void this.sweep();
    }, SWEEP_INTERVAL_MS);
  }

  /** Deletes old rooms, and takes quiet ones out of memory. */
  async sweep(): Promise<void> {
    const now = this.clock.now();
    for (const [code, live] of this.rooms) {
      const { clients, saving, unsaved, lastActive } = live;
      if (clients.size > 0 || saving || unsaved) continue;
      if (now - lastActive <= IDLE_EVICT_MS) continue;
      this.scheduler.cancel(code);
      this.rooms.delete(code);
    }
    try {
      const deleted = await this.store.sweep(now - this.roomTtlMs);
      if (deleted > 0) console.log(`Deleted ${deleted} old rooms`);
    } catch (error) {
      console.error("Old rooms could not be deleted", error);
    }
  }

  /** Stops at once, as a crash would. */
  halt(): void {
    this.scheduler.stop();
    this.clock.clearTimeout(this.sweepTimer);
    for (const { retry } of this.rooms.values()) this.clock.clearTimeout(retry);
  }

  /** Saves everything, and tells every device to come back in a moment. */
  shutdown(): Promise<void> {
    this.closing ??= (async () => {
      this.halt();
      await this.flush();
      for (const client of [...this.sessions.keys()]) {
        this.drop(client);
        client.bye("restarting");
      }
    })();
    return this.closing;
  }
}
