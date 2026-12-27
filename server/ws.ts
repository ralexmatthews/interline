import type { Server } from "node:http";
import { WebSocket, WebSocketServer, type RawData } from "ws";
import { normalizeRoomCode } from "../src/net/codes.ts";
import {
  HEARTBEAT_MS,
  MAX_MESSAGE_BYTES,
  PROTOCOL_VERSION,
  SERVER_IDLE_MS,
  WS_PATH,
  type RejectCode,
  type ServerMsg,
} from "../src/net/protocol.ts";
import { parseClientMsg } from "../src/net/schema.ts";
import { HELLO_TIMEOUT_MS } from "./config.ts";
import type { RoomClient, RoomManager } from "./rooms.ts";
import type { Clock } from "./scheduler.ts";

// The app goes by the last message. These only label the end of a connection.
const CLOSE_RESTARTING = 1012;
const CLOSE_BYE = 4000;
const CLOSE_VERSION = 4002;
const CLOSE_NO_HELLO = 4008;

export type WsHandle = {
  close: () => void;
  /** Drops every connection, without waiting for an answer. */
  terminate: () => void;
};

const textOf = (data: RawData): string =>
  (Array.isArray(data)
    ? Buffer.concat(data)
    : Buffer.from(data as ArrayBuffer)
  ).toString("utf8");

/** So that even a message that makes no sense gets an answer with its id. */
function idOf(raw: string): string | undefined {
  try {
    const { id } = JSON.parse(raw);
    return typeof id === "string" && id.length <= 64 ? id : undefined;
  } catch {
    return undefined;
  }
}

/** Connects sockets at `WS_PATH` to rooms. */
export function attachWebSocket(
  server: Server,
  options: {
    manager: RoomManager;
    clock: Clock;
    helloTimeoutMs?: number;
    heartbeatMs?: number;
    idleMs?: number;
  },
): WsHandle {
  const { manager, clock } = options;
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE_BYTES,
    // Every message has the whole game in it, which gets a lot smaller.
    perMessageDeflate: true,
  });
  const lastHeard = new Map<WebSocket, number>();

  server.on("upgrade", (request, socket, head) => {
    const [path] = (request.url ?? "").split("?");
    const refusal =
      path !== WS_PATH
        ? "404 Not Found"
        : manager.shuttingDown
          ? "503 Service Unavailable"
          : null;
    if (refusal === null)
      return wss.handleUpgrade(request, socket, head, connect);
    // Without this, one that is gone already would stop the server.
    socket.on("error", () => {});
    socket.end(`HTTP/1.1 ${refusal}\r\nConnection: close\r\n\r\n`);
  });

  function connect(ws: WebSocket): void {
    lastHeard.set(ws, clock.now());
    const send = (msg: ServerMsg): void => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    };
    const reject = (code: RejectCode, message: string, id?: string): void =>
      send({ t: "reject", ...(id !== undefined && { id }), code, message });
    const client: RoomClient = {
      send,
      bye: (reason) => {
        send({ t: "bye", reason });
        ws.close(
          reason === "restarting" ? CLOSE_RESTARTING : CLOSE_BYE,
          reason,
        );
      },
    };

    let attached = false;
    const helloTimer = clock.setTimeout(() => {
      if (!attached) ws.close(CLOSE_NO_HELLO, "no hello");
    }, options.helloTimeoutMs ?? HELLO_TIMEOUT_MS);

    async function handle(raw: string): Promise<void> {
      const parsed = parseClientMsg(raw);
      if (!parsed.ok) return reject("bad_message", parsed.error, idOf(raw));
      const { msg } = parsed;
      if (msg.t === "ping") return send({ t: "pong", n: msg.n });
      if (msg.t === "revealCodes") return manager.revealCodes(client);
      if (msg.t !== "hello") return manager.command(client, msg);

      if (attached) return reject("bad_message", "Already connected");
      if (msg.proto !== PROTOCOL_VERSION) {
        reject("proto_mismatch", "Reload to get the latest version");
        ws.close(CLOSE_VERSION, "version");
        return;
      }
      const code = normalizeRoomCode(msg.code);
      const refusal = await manager.attach(code, client, msg.auth);
      if (refusal) return reject(refusal.code, refusal.message);
      attached = true;
      clock.clearTimeout(helloTimer);
      // It may have closed while the room was loading.
      if (ws.readyState !== WebSocket.OPEN) manager.detach(client);
    }

    // One at a time, in order.
    let queue = Promise.resolve();
    ws.on("message", (data) => {
      lastHeard.set(ws, clock.now());
      const raw = textOf(data);
      queue = queue
        .then(() => handle(raw))
        .catch((error: unknown) => {
          console.error("A message failed", error);
          reject(
            "unavailable",
            "Something went wrong on the server",
            idOf(raw),
          );
        });
    });
    ws.on("pong", () => lastHeard.set(ws, clock.now()));
    ws.on("close", () => {
      clock.clearTimeout(helloTimer);
      lastHeard.delete(ws);
      manager.detach(client);
    });
    // It closes next.
    ws.on("error", ({ message }) => console.warn("Socket error:", message));
  }

  let heartbeat: unknown;
  const beat = (): void => {
    const cutoff = clock.now() - (options.idleMs ?? SERVER_IDLE_MS);
    for (const [ws, at] of lastHeard) {
      if (at < cutoff) ws.terminate();
      else if (ws.readyState === WebSocket.OPEN) ws.ping();
    }
    heartbeat = clock.setTimeout(beat, options.heartbeatMs ?? HEARTBEAT_MS);
  };
  heartbeat = clock.setTimeout(beat, options.heartbeatMs ?? HEARTBEAT_MS);

  return {
    close: () => {
      clock.clearTimeout(heartbeat);
      for (const ws of lastHeard.keys())
        if (ws.readyState === WebSocket.OPEN)
          ws.close(CLOSE_RESTARTING, "restarting");
      wss.close();
    },
    terminate: () => {
      for (const ws of lastHeard.keys()) ws.terminate();
    },
  };
}
