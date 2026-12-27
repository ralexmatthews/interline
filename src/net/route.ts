import { isRoomCode, normalizeRoomCode } from "./codes.ts";

/** Where the address puts this device: `/` is a game played here, `/r/CODE` a
 * seat in an online game, and `/tv/CODE` its big screen. */
export type NetRoute = { kind: "local" } | OnlineRoute;
export type OnlineRoute = { kind: "seat" | "tv"; code: string };

const LOCAL: NetRoute = { kind: "local" };

export function parseRoute(pathname: string): NetRoute {
  const match = /^\/(r|tv)\/([^/]+)\/?$/i.exec(pathname);
  if (!match) return LOCAL;
  let raw: string;
  try {
    raw = decodeURIComponent(match[2]!);
  } catch {
    return LOCAL;
  }
  const code = normalizeRoomCode(raw);
  if (!isRoomCode(code)) return LOCAL;
  return { kind: match[1]!.toLowerCase() === "r" ? "seat" : "tv", code };
}

export function routePath(route: NetRoute): string {
  if (route.kind === "local") return "/";
  return `/${route.kind === "seat" ? "r" : "tv"}/${route.code}`;
}

export const sameRoute = (a: NetRoute, b: NetRoute): boolean =>
  routePath(a) === routePath(b);

type SetAddress = (data: null, unused: string, url: string) => void;
/** The part of `history` that is used. */
export type HistoryLike = { pushState: SetAddress; replaceState: SetAddress };

/** Puts the route in the address bar, unless it is there already. */
export function navigate(
  route: NetRoute,
  at: { history: HistoryLike; pathname: string },
  replace = false,
): void {
  const path = routePath(route);
  if (at.pathname === path) return;
  if (replace) at.history.replaceState(null, "", path);
  else at.history.pushState(null, "", path);
}
