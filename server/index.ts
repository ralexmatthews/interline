import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { getRequestListener } from "@hono/node-server";
import { createApp } from "./app.ts";
import { readBuildId } from "./buildId.ts";
import { loadConfig } from "./config.ts";
import { RoomManager, type Random } from "./rooms.ts";
import { realClock, type Clock } from "./scheduler.ts";
import { createMemoryRoomStore } from "./store/memory.ts";
import { createPgRoomStore } from "./store/pg.ts";
import type { RoomStore } from "./store/types.ts";
import { attachWebSocket } from "./ws.ts";

const FORCE_CLOSE_MS = 3_000;

export type StartOptions = {
  port: number;
  /** Closed by whoever made it. */
  store: RoomStore;
  distDir?: string | null;
  buildId?: string;
  roomTtlMs?: number;
  // For tests.
  clock?: Clock;
  random?: Random;
  pauseScale?: number;
  heartbeatMs?: number;
  idleMs?: number;
  helloTimeoutMs?: number;
  forceCloseMs?: number;
};
export type RunningServer = {
  port: number;
  manager: RoomManager;
  /** Saves everything first, and tells the devices to come back. */
  shutdown: () => Promise<void>;
  /** Saves nothing, as in a crash. */
  crash: () => Promise<void>;
};

export async function startServer({
  port,
  store,
  distDir = null,
  clock = realClock,
  heartbeatMs,
  idleMs,
  helloTimeoutMs,
  forceCloseMs = FORCE_CLOSE_MS,
  ...rest
}: StartOptions): Promise<RunningServer> {
  const manager = new RoomManager({ store, clock, ...rest });
  const app = createApp({ manager, distDir });
  const server = createServer(getRequestListener(app.fetch));
  const ws = attachWebSocket(server, {
    manager,
    clock,
    heartbeatMs,
    idleMs,
    helloTimeoutMs,
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    // On every address, IPv6 too, which Railway's own checks may use.
    server.listen(port, resolve);
  });
  manager.startSweeping();

  let closing: Promise<void> | null = null;
  const close = (stop: () => unknown): Promise<void> =>
    (closing ??= (async () => {
      await stop();
      ws.close();
      await new Promise<void>((resolve) => {
        const force = setTimeout(() => {
          // A device that lost its signal never answers.
          ws.terminate();
          server.closeAllConnections();
        }, forceCloseMs);
        server.close(() => {
          clearTimeout(force);
          resolve();
        });
        server.closeIdleConnections();
      });
    })());

  return {
    port: (server.address() as AddressInfo).port,
    manager,
    shutdown: () => close(() => manager.shutdown()),
    crash: () => close(() => manager.halt()),
  };
}

async function main(): Promise<void> {
  const { port, databaseUrl, roomTtlMs, distDir } = loadConfig();
  if (!databaseUrl)
    console.log("No DATABASE_URL: rooms are lost when the server stops.");
  const store = databaseUrl
    ? await createPgRoomStore(databaseUrl)
    : createMemoryRoomStore();
  const buildId = readBuildId(distDir);
  const server = await startServer({
    port,
    store,
    distDir,
    buildId,
    roomTtlMs,
  });
  console.log(`Interline is at http://localhost:${server.port}, ${buildId}`);

  const stop = async (signal: string): Promise<void> => {
    console.log(`${signal}: saving every room`);
    try {
      await server.shutdown();
      await store.close();
      process.exit(0);
    } catch (error) {
      console.error("Could not stop cleanly", error);
      process.exit(1);
    }
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

if (import.meta.main)
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
