import { describe, expect, it } from "vitest";
import { withBuy, withLeg, withSleep } from "../app/plan.ts";
import { waysBetween } from "../engine/index.ts";
import { MAX_NAME_LENGTH, MAX_ROUTE, type ClientMsg } from "./protocol.ts";
import { parseClientMsg } from "./schema.ts";

const ok = (msg: unknown) => parseClientMsg(JSON.stringify(msg)).ok;

describe("what the server lets in", () => {
  it("includes everything a phone sends", () => {
    const plan = withLeg([], waysBetween("Denver", "Kansas City")[0]!.path);
    // Undoing a stop leaves fields behind that are undefined.
    const undone = withSleep(withBuy(plan, 2, "I-70"), 2);
    const twice = withBuy(withBuy(plan, 2, "I-70"), 2, "I-70");
    const msgs: ClientMsg[] = [
      { t: "join", name: "Ann" },
      {
        t: "route",
        id: "1",
        plan: { from: "Denver", steps: undone },
        going: false,
      },
      {
        t: "route",
        id: "2",
        plan: { from: "Denver", steps: twice },
        auto: true,
      },
      { t: "action", id: "3", action: { type: "pickUp", player: "p0" } },
    ];
    for (const msg of msgs) {
      const raw = JSON.stringify(msg);
      expect(parseClientMsg(raw)).toEqual({ ok: true, msg: JSON.parse(raw) });
    }
  });

  it("trims names, and refuses empty and long ones", () => {
    expect(parseClientMsg('{"t":"join","name":" Ann "}')).toEqual({
      ok: true,
      msg: { t: "join", name: "Ann" },
    });
    expect(ok({ t: "join", name: "  " })).toBe(false);
    expect(ok({ t: "join", name: "x".repeat(MAX_NAME_LENGTH + 1) })).toBe(
      false,
    );
  });

  it("refuses text that Postgres could not store", () => {
    expect(ok({ t: "join", name: "Zoë 🚚" })).toBe(true);
    expect(ok({ t: "join", name: "a\u0000b" })).toBe(false);
    expect(ok({ t: "join", name: "a\ud800" })).toBe(false);
    expect(ok({ t: "route", id: "a\u0000", auto: true })).toBe(false);
  });

  it("does not include anything else", () => {
    const plan = Array.from({ length: MAX_ROUTE + 1 }, () => ({ spot: "x" }));
    expect(ok({ t: "route", id: "1", plan: { from: "x", steps: plan } })).toBe(
      false,
    );
    expect(ok({ t: "step" })).toBe(false);
    expect(ok({ t: "start", extra: 1 })).toBe(false);
    expect(ok({ t: "removeSeat", seat: -1, rev: 1 })).toBe(false);
    expect(ok({ t: "action", id: "1", action: { type: "win" } })).toBe(false);
    expect(ok(null)).toBe(false);
    expect(parseClientMsg("{").ok).toBe(false);
  });
});
