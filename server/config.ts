import { fileURLToPath } from "node:url";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PORT = 8788;
const DEFAULT_ROOM_DAYS = 14;
export const DEFAULT_ROOM_TTL_MS = DEFAULT_ROOM_DAYS * DAY_MS;

/** A room nobody is connected to leaves memory after this long. It stays in the
 * database. */
export const IDLE_EVICT_MS = 30 * 60 * 1000;
export const SWEEP_INTERVAL_MS = 60 * 60 * 1000;
/** A new socket has to say hello this soon. */
export const HELLO_TIMEOUT_MS = 5_000;
/** Wrong seat and host codes a room allows in this time, so nobody can try them
 * all. */
export const WRONG_CODES = 8;
export const WRONG_CODES_MS = 10 * 60 * 1000;
/** New rooms the server allows in this time, so nobody can fill it up. */
export const NEW_ROOMS = 30;
export const NEW_ROOMS_MS = 10 * 60 * 1000;

export type ServerConfig = {
  port: number;
  databaseUrl: string | null;
  /** Rooms nobody has touched for this long are deleted. */
  roomTtlMs: number;
  /** The built app. */
  distDir: string;
};

function wholeNumber(text: string | undefined, fallback: number): number {
  if (!text?.trim()) return fallback;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 0)
    throw new Error(`Expected a whole number, not "${text}"`);
  return value;
}

export const loadConfig = (
  env: Record<string, string | undefined> = process.env,
): ServerConfig => ({
  port: wholeNumber(env.PORT, DEFAULT_PORT),
  databaseUrl: env.DATABASE_URL || null,
  roomTtlMs: wholeNumber(env.ROOM_TTL_DAYS, DEFAULT_ROOM_DAYS) * DAY_MS,
  distDir: fileURLToPath(new URL("../dist", import.meta.url)),
});
