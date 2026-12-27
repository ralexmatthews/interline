import type { SocketLike } from "./client.ts";
import type { ClientMsg, RoomView, ServerMsg } from "./protocol.ts";

/** A socket whose other end is the test. */
export class FakeSocket implements SocketLike {
  readyState = 0;
  readonly sent: ClientMsg[] = [];
  onopen: SocketLike["onopen"] = null;
  onmessage: SocketLike["onmessage"] = null;
  onclose: SocketLike["onclose"] = null;

  send(data: string): void {
    if (this.readyState !== 1) throw new Error("This socket is not open");
    this.sent.push(JSON.parse(data));
  }
  close(): void {
    this.readyState = 3;
  }

  // The other end.
  open(): void {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }
  give(msg: ServerMsg): void {
    this.onmessage?.(
      new MessageEvent("message", { data: JSON.stringify(msg) }),
    );
  }
  /** As when the network is gone. */
  fail(): void {
    this.readyState = 3;
    this.onclose?.(new Event("close") as CloseEvent);
  }
  /** What was sent of one type. */
  of<T extends ClientMsg["t"]>(type: T): Extract<ClientMsg, { t: T }>[] {
    return this.sent.filter((msg) => msg.t === type) as never;
  }
}

/** Every socket that was opened, the latest last. */
export function fakeSockets() {
  const all: FakeSocket[] = [];
  return {
    all,
    open: () => {
      all.push(new FakeSocket());
      return all.at(-1)!;
    },
    get last() {
      return all.at(-1)!;
    },
  };
}

export const lobby = (edit: Partial<RoomView> = {}): RoomView => ({
  code: "ABCD",
  rev: 1,
  status: "lobby",
  seats: [],
  game: null,
  tv: true,
  hostConnected: true,
  hostRejoinCode: null,
  you: null,
  ...edit,
});
