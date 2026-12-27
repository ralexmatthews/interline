import { WebSocket } from "ws";
import { decide, newMemories } from "../../src/bots/decide.ts";
import {
  NEW_ROOM_PATH,
  PROTOCOL_VERSION,
  WS_PATH,
  type Auth,
  type ClientMsg,
  type CreateRoomResponse,
  type RoomView,
  type ServerMsg,
} from "../../src/net/protocol.ts";
import type { RunningServer } from "../index.ts";

type Message<T extends ServerMsg["t"]> = Extract<ServerMsg, { t: T }>;

const TIMEOUT_MS = 5_000;

async function newRoom(
  { port }: RunningServer,
  as: keyof typeof NEW_ROOM_PATH,
): Promise<CreateRoomResponse> {
  const url = `http://localhost:${port}${NEW_ROOM_PATH[as]}`;
  return (await fetch(url, { method: "POST" })).json() as never;
}

/** With a big screen, which `hostToken` is for. */
export async function makeRoom(
  server: RunningServer,
): Promise<{ code: string; hostToken: string }> {
  const { code, hostToken } = await newRoom(server, "tv");
  return { code, hostToken: hostToken! };
}

export const makePhoneRoom = (server: RunningServer) =>
  newRoom(server, "phones");

/** A device, over a real socket. */
export class TestClient {
  readonly ws: WebSocket;
  readonly closed: Promise<number>;
  /** Everything it was sent. */
  readonly got: ServerMsg[] = [];
  /** How much of that `next` has been through. */
  private read = 0;
  room: RoomView | null = null;
  private wakers = new Set<() => void>();

  private constructor(port: number) {
    this.ws = new WebSocket(`ws://localhost:${port}${WS_PATH}`);
    this.closed = new Promise((resolve) => this.ws.once("close", resolve));
    this.ws.on("message", (data) => {
      const msg = JSON.parse(String(data)) as ServerMsg;
      this.got.push(msg);
      if (msg.t === "welcome" || msg.t === "room") this.room = msg.room;
      for (const wake of [...this.wakers]) wake();
    });
  }

  static async open({ port }: RunningServer): Promise<TestClient> {
    const client = new TestClient(port);
    await new Promise((resolve, reject) => {
      client.ws.once("open", resolve);
      client.ws.once("error", reject);
    });
    return client;
  }

  /** Says hello too. */
  static async join(
    server: RunningServer,
    code: string,
    auth: Auth = { kind: "view" },
  ): Promise<TestClient> {
    const client = await TestClient.open(server);
    client.hello(code, auth);
    await client.next("welcome");
    return client;
  }

  hello(code: string, auth: Auth, proto = PROTOCOL_VERSION): void {
    this.send({ t: "hello", proto, buildId: "test", code, auth });
  }
  send(msg: ClientMsg): void {
    this.ws.send(JSON.stringify(msg));
  }

  /** Calls it now, and after every message. */
  watch(run: () => void): void {
    this.wakers.add(run);
    run();
  }

  private until<T>(find: () => T | undefined, what: string): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.wakers.delete(check);
        reject(new Error(`Waited too long for ${what}`));
      }, TIMEOUT_MS);
      const check = (): void => {
        const found = find();
        if (found === undefined) return;
        clearTimeout(timer);
        this.wakers.delete(check);
        resolve(found);
      };
      this.watch(check);
    });
  }

  /** The next message of this type. Skips others. */
  next<T extends ServerMsg["t"]>(type: T): Promise<Message<T>> {
    return this.until(() => {
      const at = this.got.findIndex(
        (msg, i) => i >= this.read && msg.t === type,
      );
      if (at < 0) return undefined;
      this.read = at + 1;
      return this.got[at] as Message<T>;
    }, type);
  }

  roomWhere(test: (room: RoomView) => boolean): Promise<RoomView> {
    return this.until(
      () => (this.room && test(this.room) ? this.room : undefined),
      "the room",
    );
  }

  async close(): Promise<void> {
    this.ws.close();
    await this.closed;
  }
}

/** Joins the lobby, and gives the secret to come back with. */
export async function takeSeat(
  server: RunningServer,
  code: string,
  name: string,
): Promise<{ client: TestClient; token: string }> {
  const client = await TestClient.join(server, code);
  client.send({ t: "join", name });
  const { token } = await client.next("credentials");
  await client.next("welcome");
  return { client, token };
}

/** Plays this device's seat the way a bot would, one action at a time. */
export function playSeat(client: TestClient, tag: string): void {
  let [memory] = newMemories(1);
  let count = 0;
  let answers = 0;
  client.watch(() => {
    answers = client.got.filter(
      (msg) => (msg.t === "ack" || msg.t === "reject") && msg.id !== undefined,
    ).length;
    const { room } = client;
    if (answers < count || room?.status !== "playing" || !room.you) return;
    const { game } = room;
    if (game!.players[game!.current]!.bot !== null) return;
    const decision = decide(game!, memory!);
    memory = decision.memory;
    const id = `${tag}-${++count}`;
    client.send({ t: "action", id, action: decision.action });
  });
}
