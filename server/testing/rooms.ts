import { withLeg, type Plan } from "../../src/app/plan.ts";
import { waysBetween } from "../../src/engine/index.ts";
import {
  createRoom,
  reduceRoom,
  type Caller,
  type RoomCmd,
  type RoomCtx,
  type RoomResult,
} from "../room.ts";
import type { RoomData } from "../roomTypes.ts";

export const HOST: Caller = { kind: "host" };
export const VIEW: Caller = { kind: "view" };
export const SYSTEM: Caller = { kind: "system" };
export const seat = (index: number): Caller => ({ kind: "seat", seat: index });

/** Counts instead of drawing, so every secret is known: t1, t2, ... */
export function testCtx(edit: Partial<RoomCtx> = {}): RoomCtx {
  let count = 0;
  return {
    now: 5_000,
    random: () => 0.5,
    newToken: () => `t${++count}`,
    newRejoinCode: (digits) => String(++count).padStart(digits, "0"),
    newSeed: () => 7,
    hash: (token) => `#${token}`,
    awayFor: () => null,
    ...edit,
  };
}

/** A room that things can be done to one after another. */
export function testRoom(ctx = testCtx(), tv = true) {
  let { room } = createRoom("ABCD", ctx, tv);
  const run = (
    caller: Caller,
    cmd: RoomCmd,
    now: RoomCtx = ctx,
  ): Extract<RoomResult, { ok: true }> => {
    const result = reduceRoom(room, caller, cmd, now);
    if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
    room = result.room;
    return result;
  };
  return {
    ctx,
    run,
    get room(): RoomData {
      return room;
    },
    set room(next: RoomData) {
      room = next;
    },
    /** The code it is refused with, or null. */
    refusal: (caller: Caller, cmd: RoomCmd, now: RoomCtx = ctx) => {
      const result = reduceRoom(room, caller, cmd, now);
      return result.ok ? null : result.code;
    },
  };
}

/** Ann and Bo on the road, in Denver and Miami, with Ann to drive. */
export function onRoad(ctx?: RoomCtx) {
  const table = testRoom(ctx);
  table.run(VIEW, { t: "join", name: "Ann" });
  table.run(VIEW, { t: "join", name: "Bo" });
  table.run(HOST, { t: "start" });
  for (const [i, city] of ["Denver", "Miami"].entries())
    table.run(seat(i), {
      t: "action",
      id: `start${i}`,
      action: { type: "chooseStart", player: `p${i}`, city },
    });
  return table;
}

export const way = (from: string, to: string): Plan =>
  withLeg([], waysBetween(from, to)[0]!.path);
