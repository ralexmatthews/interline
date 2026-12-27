import { describe, expect, it, vi } from "vitest";
import { navigate, parseRoute, routePath } from "./route.ts";

describe("addresses", () => {
  it("lead to a seat or the big screen of a room", () => {
    expect(parseRoute("/r/abcd")).toEqual({ kind: "seat", code: "ABCD" });
    expect(parseRoute("/R/ab-cd/")).toEqual({ kind: "seat", code: "ABCD" });
    expect(parseRoute("/tv/WXYZ")).toEqual({ kind: "tv", code: "WXYZ" });
  });

  it("mean a game played here for everything else", () => {
    for (const path of [
      "/",
      "",
      "/r/",
      "/r/ABC",
      "/r/ABIO",
      "/tv/ABCDE",
      "/x/ABCD",
      "/r/ABCD/x",
      "/r/%E0%A4%A",
    ])
      expect(parseRoute(path)).toEqual({ kind: "local" });
  });

  it("are changed only when they differ", () => {
    const history = {
      pushState: vi.fn<History["pushState"]>(),
      replaceState: vi.fn<History["replaceState"]>(),
    };
    const seat = { kind: "seat", code: "ABCD" } as const;
    navigate(seat, { history, pathname: routePath(seat) });
    expect(history.pushState).not.toHaveBeenCalled();
    navigate(seat, { history, pathname: "/" });
    expect(history.pushState).toHaveBeenCalledWith(null, "", "/r/ABCD");
    navigate({ kind: "local" }, { history, pathname: "/r/ABCD" }, true);
    expect(history.replaceState).toHaveBeenCalledWith(null, "", "/");
  });
});
