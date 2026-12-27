import { isRoomCode } from "./codes.ts";
import type { OnlineRoute } from "./route.ts";

/** Apart from the game saved on this device, which online play never touches. */
export const SESSION_KEY = "interline.online";
/** As long as the server keeps a room. */
export const SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export type SessionRole = "host" | "seat";
type Tokens = Partial<Record<SessionRole, string>>;
type Sessions = {
  /** A device can be both the TV and a player in one room. */
  rooms: Record<string, Tokens & { savedAt: number }>;
  /** Offered in the menu. */
  last: OnlineRoute | null;
};

/** What gets this device back into its rooms after a reload or a closed tab. */
export type SessionStore = {
  token: (code: string, role: SessionRole) => string | null;
  setToken: (code: string, role: SessionRole, token: string) => void;
  dropToken: (code: string, role: SessionRole) => void;
  last: () => OnlineRoute | null;
  setLast: (route: OnlineRoute | null) => void;
  /** Everything about a room. */
  forget: (code: string) => void;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Keeps what makes sense and is recent. */
function parse(text: string | null, now: number): Sessions {
  const sessions: Sessions = { rooms: {}, last: null };
  let data: unknown;
  try {
    data = JSON.parse(text ?? "null");
  } catch {
    return sessions;
  }
  if (!isObject(data)) return sessions;
  for (const [code, room] of Object.entries(
    isObject(data.rooms) ? data.rooms : {},
  )) {
    if (!isObject(room)) continue;
    const { savedAt, host, seat } = room;
    if (typeof savedAt !== "number" || now - savedAt > SESSION_MAX_AGE_MS)
      continue;
    sessions.rooms[code] = {
      savedAt,
      ...(typeof host === "string" && { host }),
      ...(typeof seat === "string" && { seat }),
    };
  }
  const { last } = data;
  if (
    isObject(last) &&
    (last.kind === "seat" || last.kind === "tv") &&
    typeof last.code === "string" &&
    isRoomCode(last.code) &&
    sessions.rooms[last.code]
  )
    sessions.last = { kind: last.kind, code: last.code };
  return sessions;
}

export function createSessionStore(options: {
  storage: Storage;
  now: () => number;
}): SessionStore {
  const { storage, now } = options;
  /** Used once the browser will not store it, so it lasts as long as the
   * page. */
  let unstored: Sessions | null = null;

  const read = (): Sessions => {
    if (unstored) return unstored;
    try {
      return parse(storage.getItem(SESSION_KEY), now());
    } catch {
      return { rooms: {}, last: null };
    }
  };
  const change = (edit: (sessions: Sessions) => void): void => {
    const sessions = read();
    edit(sessions);
    try {
      storage.setItem(SESSION_KEY, JSON.stringify(sessions));
      unstored = null;
    } catch {
      unstored = sessions;
    }
  };

  return {
    token: (code, role) => read().rooms[code]?.[role] ?? null,
    setToken: (code, role, token) =>
      change(({ rooms }) => {
        rooms[code] = { ...rooms[code], [role]: token, savedAt: now() };
      }),
    dropToken: (code, role) =>
      change(({ rooms }) => void delete rooms[code]?.[role]),
    last: () => read().last,
    setLast: (route) =>
      change((sessions) => {
        sessions.last = route;
        if (route)
          sessions.rooms[route.code] = {
            ...sessions.rooms[route.code],
            savedAt: now(),
          };
      }),
    forget: (code) =>
      change((sessions) => {
        delete sessions.rooms[code];
        if (sessions.last?.code === code) sessions.last = null;
      }),
  };
}
