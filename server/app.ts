import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { isRoomCode, normalizeRoomCode } from "../src/net/codes.ts";
import {
  ShuttingDownError,
  TooManyRoomsError,
  type RoomManager,
} from "./rooms.ts";

/** The HTTP side: making rooms, and the app itself. Without a build in
 * `distDir` there is only the API. */
export function createApp({
  manager,
  distDir,
}: {
  manager: RoomManager;
  distDir: string | null;
}): Hono {
  const app = new Hono();

  app.get("/healthz", (c) => c.text("ok"));

  app.post("/api/rooms", async (c) => {
    try {
      return c.json(await manager.create(c.req.query("tv") !== "no"));
    } catch (error) {
      if (error instanceof ShuttingDownError)
        return c.json({ error: "The server is restarting" }, 503);
      if (error instanceof TooManyRoomsError)
        return c.json({ error: "Too many new rooms" }, 429);
      console.error("A room could not be made", error);
      return c.json({ error: "The room could not be made" }, 500);
    }
  });

  app.get("/api/rooms/:code", async (c) => {
    const code = normalizeRoomCode(c.req.param("code"));
    try {
      const info = isRoomCode(code) ? await manager.info(code) : null;
      return info
        ? c.json(info)
        : c.json({ error: "There is no such room" }, 404);
    } catch (error) {
      console.error(`[${code}] could not be loaded`, error);
      return c.json({ error: "The room could not be loaded" }, 503);
    }
  });

  app.all("/api/*", (c) => c.json({ error: "Not found" }, 404));

  const index = distDir && join(distDir, "index.html");
  if (!distDir || !index || !existsSync(index)) return app;

  app.use("*", async (c, next) => {
    await next();
    if (c.res.status !== 200) return;
    // Only these have their contents in their names. The rest, the service
    // worker above all, has to be checked every time.
    c.header(
      "Cache-Control",
      c.req.path.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    );
  });
  app.use("*", serveStatic({ root: distDir }));
  // Addresses like /r/ABCD are the app's own.
  app.get("*", async (c) =>
    c.req.path.split("/").at(-1)!.includes(".")
      ? c.text("Not found", 404)
      : c.html(await readFile(index, "utf8")),
  );
  return app;
}
