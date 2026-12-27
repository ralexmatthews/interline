import type { GameState } from "../engine/index.ts";
import {
  CLIENT_SILENCE_MS,
  PROTOCOL_VERSION,
  type Auth,
  type ByeReason,
  type ClientMsg,
  type RejectCode,
  type RoomView,
  type ServerMsg,
} from "./protocol.ts";

export const BACKOFF_MAX_MS = 10_000;
const BACKOFF_FIRST_MS = 500;
const PING_MS = 10_000;
/** For the server to answer a new socket. */
const WELCOME_MS = 10_000;
/** A page that wakes up checks its socket if nothing came in for this long. */
const STALE_MS = 5_000;
const PROBE_MS = 2_000;
const RESTART_MS = 300;
const TICK_MS = 1_000;
/** Between two changes of the game, so that trucks move and do not jump. */
const PACE_MS = 60;
/** With more changes waiting than this, it skips to the last. */
export const MAX_BACKLOG = 20;

export type SocketState =
  "idle" | "connecting" | "open" | "reconnecting" | "closed";
/** Why it will not connect by itself any more. */
export type CloseReason = ByeReason | RejectCode;

/** The part of WebSocket that is used. */
export type SocketLike = {
  readonly readyState: number;
  send: (data: string) => void;
  close: () => void;
  onopen: ((event: Event) => void) | null;
  onmessage: ((event: MessageEvent) => void) | null;
  onclose: ((event: CloseEvent) => void) | null;
};
export type Events = Pick<
  EventTarget,
  "addEventListener" | "removeEventListener"
>;
export type RoomSocketOptions = {
  code: string;
  open: () => SocketLike;
  /** Asked before every hello, as it can change. */
  auth: () => Auth;
  onMessage: (msg: ServerMsg) => void;
  onState: (state: SocketState, reason: CloseReason | null) => void;
  /** The server has another version of the app. */
  onOutdated: () => void;
  buildId: string;
  window: Events;
  document: Events & { readonly visibilityState: string };
  random?: () => number;
};

const OPEN = 1;

/** Longer after every failure, and never quite the same for two phones. */
export const backoff = (failures: number, random: number): number =>
  Math.min(
    BACKOFF_MAX_MS,
    Math.round(BACKOFF_FIRST_MS * 2 ** failures * (0.75 + 0.5 * random)),
  );

/**
 * The connection to a room. It connects again whenever it is lost, notices the
 * dead sockets browsers say nothing about, such as on a phone that was locked,
 * and hands on changes of the game at a pace the eye can follow.
 */
export class RoomSocket {
  private readonly options: RoomSocketOptions;
  private state: SocketState = "idle";
  private ws: SocketLike | null = null;
  private openedAt = 0;
  private welcomed = false;
  private everWelcomed = false;
  private failures = 0;
  private heardAt = 0;
  private pingedAt = 0;
  private pings = 0;
  private retryTimer: Timer;
  private probeTimer: Timer;
  private tickTimer: ReturnType<typeof setInterval> | undefined;

  /** Waiting to be handed on. `paced` ones change the game. */
  private queue: { msg: ServerMsg; paced: boolean }[] = [];
  private paceTimer: Timer;
  private pacedAt = -Infinity;
  private game: GameState | null = null;
  private gameJson = "null";

  constructor(options: RoomSocketOptions) {
    this.options = options;
  }

  start(): void {
    if (this.state !== "idle" && this.state !== "closed") return;
    this.failures = 0;
    this.listen(true);
    clearInterval(this.tickTimer);
    this.tickTimer = setInterval(() => this.tick(), TICK_MS);
    this.connect();
  }

  /** For good, unless it is started again. */
  stop(): void {
    this.end();
    this.clearQueue();
    this.setState("idle");
  }

  /** False while not connected. */
  send(msg: ClientMsg): boolean {
    if (!this.ws || !this.welcomed || this.ws.readyState !== OPEN) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  private setState(state: SocketState, reason: CloseReason | null = null) {
    this.state = state;
    this.options.onState(state, reason);
  }

  private listen(on: boolean): void {
    const method = on ? "addEventListener" : "removeEventListener";
    const { window, document } = this.options;
    window[method]("online", this.onChange);
    window[method]("pageshow", this.onChange);
    window[method]("offline", this.onChange);
    document[method]("visibilitychange", this.onVisible);
  }

  private connect(): void {
    this.abandon();
    this.setState(this.everWelcomed ? "reconnecting" : "connecting");
    let ws: SocketLike;
    try {
      ws = this.options.open();
    } catch {
      return this.retry();
    }
    this.ws = ws;
    this.openedAt = Date.now();
    ws.onopen = () => {
      const { buildId, code, auth } = this.options;
      const hello: ClientMsg = {
        t: "hello",
        proto: PROTOCOL_VERSION,
        buildId,
        code,
        auth: auth(),
      };
      ws.send(JSON.stringify(hello));
    };
    ws.onmessage = ({ data }) => this.receive(String(data));
    ws.onclose = () => this.retry();
  }

  /** Lets go of the socket. Whatever it still says is ignored. */
  private abandon(): void {
    clearTimeout(this.retryTimer);
    clearTimeout(this.probeTimer);
    this.probeTimer = undefined;
    this.welcomed = false;
    const { ws } = this;
    if (!ws) return;
    this.ws = null;
    ws.onopen = ws.onmessage = ws.onclose = null;
    ws.close();
  }

  private retry(
    wait = backoff(this.failures++, (this.options.random ?? Math.random)()),
  ): void {
    this.abandon();
    this.setState(this.everWelcomed ? "reconnecting" : "connecting");
    this.retryTimer = setTimeout(() => this.connect(), wait);
  }

  private end(): void {
    this.abandon();
    this.listen(false);
    clearInterval(this.tickTimer);
  }

  private close(reason: CloseReason): void {
    this.end();
    this.setState("closed", reason);
  }

  /** Goes by the clock, as timers are slow or stop in the background. */
  private tick(): void {
    if (!this.ws) return;
    const now = Date.now();
    if (!this.welcomed) {
      if (now - this.openedAt >= WELCOME_MS) this.retry();
    } else if (now - this.heardAt >= CLIENT_SILENCE_MS) this.retry();
    else if (now - this.pingedAt >= PING_MS) this.ping();
  }

  private ping(): void {
    this.pingedAt = Date.now();
    this.send({ t: "ping", n: ++this.pings });
  }

  /** The network came, went or changed, or the page is back from the cache. */
  private readonly onChange = (): void => this.wake(true);
  private readonly onVisible = (): void => {
    if (this.options.document.visibilityState === "visible") this.wake(false);
  };

  /** Connects without waiting any longer, or checks that the socket lives. */
  private wake(suspect: boolean): void {
    const now = Date.now();
    if (!this.ws) return this.connect();
    if (!this.welcomed) {
      if (now - this.openedAt > PROBE_MS) this.connect();
      return;
    }
    if (!suspect && now - this.heardAt < STALE_MS) return;
    if (this.probeTimer !== undefined) return;
    this.ping();
    this.probeTimer = setTimeout(() => this.connect(), PROBE_MS);
  }

  private receive(data: string): void {
    this.heardAt = Date.now();
    clearTimeout(this.probeTimer);
    this.probeTimer = undefined;
    const msg = JSON.parse(data) as ServerMsg;
    switch (msg.t) {
      case "pong":
        return;
      case "welcome":
        return this.onWelcome(msg);
      case "bye":
        return this.onBye(msg);
      case "credentials":
        // Must not get lost in the queue.
        return this.options.onMessage(msg);
      case "room":
        return this.enqueue(msg, this.keepGame(msg.room));
      case "reject":
        if (!this.welcomed) return this.onRefused(msg);
    }
    this.enqueue(msg, false);
  }

  private onWelcome(msg: Extract<ServerMsg, { t: "welcome" }>): void {
    // What waits is older than this, but answers still count.
    const answers = this.queue.filter(({ msg: { t } }) => t !== "room");
    this.clearQueue();
    this.keepGame(msg.room);
    this.welcomed = true;
    this.everWelcomed = true;
    this.failures = 0;
    this.pingedAt = Date.now();
    this.setState("open");
    for (const { msg: answer } of answers) this.options.onMessage(answer);
    this.options.onMessage(msg);
    const { buildId } = this.options;
    if (msg.buildId !== buildId && msg.buildId !== "dev" && buildId !== "dev")
      this.options.onOutdated();
  }

  private onBye(msg: Extract<ServerMsg, { t: "bye" }>): void {
    this.options.onMessage(msg);
    if (msg.reason === "superseded") return this.close("superseded");
    this.failures = 0;
    // One that lost its place comes back to look on.
    this.retry(msg.reason === "restarting" ? RESTART_MS : 0);
  }

  /** The hello was turned down. */
  private onRefused(msg: Extract<ServerMsg, { t: "reject" }>): void {
    this.options.onMessage(msg);
    if (msg.code === "no_room") return this.close("no_room");
    if (msg.code === "proto_mismatch") {
      this.close("proto_mismatch");
      return this.options.onOutdated();
    }
    this.retry();
  }

  /** Uses the same object as before for a game that is the same, so nothing
   * draws it again. True when it has changed. */
  private keepGame(room: RoomView): boolean {
    const json = JSON.stringify(room.game);
    const changed = json !== this.gameJson;
    if (changed) {
      this.game = room.game;
      this.gameJson = json;
    }
    room.game = this.game;
    return changed;
  }

  private enqueue(msg: ServerMsg, paced: boolean): void {
    this.queue.push({ msg, paced });
    if (this.queue.filter((waiting) => waiting.paced).length > MAX_BACKLOG)
      this.skipToLast();
    if (this.paceTimer === undefined) this.handOn();
  }

  /** Leaves out every room but the last, which gets the log of them all. */
  private skipToLast(): void {
    const rooms = this.queue.flatMap(({ msg }) =>
      msg.t === "room" ? msg : [],
    );
    const last = rooms.at(-1)!;
    last.log = rooms.flatMap(({ log }) => log);
    this.queue = this.queue.filter(
      ({ msg }) => msg.t !== "room" || msg === last,
    );
    // It may not have changed the game itself, but those before it did.
    this.queue.find(({ msg }) => msg === last)!.paced = true;
  }

  private handOn(): void {
    this.paceTimer = undefined;
    for (let next = this.queue[0]; next; next = this.queue[0]) {
      if (next.paced) {
        const wait = this.pacedAt + PACE_MS - Date.now();
        if (wait > 0) {
          this.paceTimer = setTimeout(() => this.handOn(), wait);
          return;
        }
        this.pacedAt = Date.now();
      }
      this.queue.shift();
      this.options.onMessage(next.msg);
    }
  }

  private clearQueue(): void {
    this.queue = [];
    clearTimeout(this.paceTimer);
    this.paceTimer = undefined;
  }
}

type Timer = ReturnType<typeof setTimeout> | undefined;
