import { describe, expect, it } from "vitest";
import { MAX_PLAYERS } from "../src/engine/index.ts";
import { STAND_IN_GRACE_MS } from "../src/net/protocol.ts";
import { hasStandIn, statusOf } from "./room.ts";
import { ROOM_DATA_VERSION } from "./roomTypes.ts";
import { roomViewFor } from "./roomView.ts";
import {
  HOST,
  onRoad,
  seat,
  SYSTEM,
  testCtx,
  testRoom,
  VIEW,
  way,
} from "./testing/rooms.ts";

const names = ({ room }: { room: { seats: { name: string }[] } }) =>
  room.seats.map(({ name }) => name);

describe("the lobby", () => {
  it("gives everyone who joins a seat, a secret and a code", () => {
    const table = testRoom();
    const { reply } = table.run(VIEW, { t: "join", name: "Ann" });
    expect(reply).toMatchObject({ t: "credentials", role: "seat" });
    table.run(VIEW, { t: "join", name: "Bo" });
    expect(names(table)).toEqual(["Ann", "Bo"]);
    const [ann, bo] = table.room.seats;
    expect(ann!.tokenHash).not.toBe(bo!.tokenHash);
    expect(ann!.rejoinCode).toHaveLength(4);
    expect(ann!.rejoinCode).not.toBe(bo!.rejoinCode);
    expect(table.refusal(seat(0), { t: "join", name: "Cy" })).toBe("forbidden");
    expect(table.refusal(HOST, { t: "join", name: "Cy" })).toBe("forbidden");
  });

  it("lets people rename and leave, and the host add and remove", () => {
    const table = testRoom();
    table.run(VIEW, { t: "join", name: "Ann" });
    table.run(VIEW, { t: "join", name: "Bo" });
    table.run(seat(1), { t: "rename", name: "Beau" });
    table.run(HOST, { t: "addBot" });
    expect(table.room.seats[2]).toMatchObject({
      bot: expect.any(String),
      tokenHash: null,
      rejoinCode: null,
    });
    table.run(seat(0), { t: "leaveSeat" });
    expect(names(table)[0]).toBe("Beau");
    const remove = { t: "removeSeat", seat: 0, rev: table.room.rev } as const;
    table.run(HOST, remove);
    expect(table.room.seats).toHaveLength(1);
    // A double tap does not take the next one too.
    expect(table.refusal(HOST, remove)).toBe("bad_message");
    expect(
      table.refusal(HOST, { t: "removeSeat", seat: 5, rev: table.room.rev }),
    ).toBe("bad_message");
    for (const cmd of [
      { t: "addBot" },
      { t: "removeSeat", seat: 0, rev: table.room.rev },
      { t: "start" },
    ] as const) {
      expect(table.refusal(VIEW, cmd)).toBe("forbidden");
      expect(table.refusal(seat(0), cmd)).toBe("forbidden");
    }
  });

  it("has room for only so many, bots with names of their own", () => {
    const table = testRoom();
    for (let i = 0; i < MAX_PLAYERS; i++) table.run(HOST, { t: "addBot" });
    expect(new Set(names(table)).size).toBe(MAX_PLAYERS);
    expect(table.refusal(HOST, { t: "addBot" })).toBe("room_full");
    expect(table.refusal(VIEW, { t: "join", name: "Ann" })).toBe("room_full");
    expect(table.refusal(HOST, { t: "start" })).toBe("too_few_players");
  });

  it("starts with two or more", () => {
    const table = testRoom();
    table.run(VIEW, { t: "join", name: "Ann" });
    expect(table.refusal(HOST, { t: "start" })).toBe("too_few_players");
    table.run(HOST, { t: "addBot" });
    table.run(HOST, { t: "start" });
    expect(statusOf(table.room)).toBe("playing");
    expect(table.room.table!.game.players.map(({ bot }) => bot)).toEqual([
      null,
      table.room.seats[1]!.bot,
    ]);
    expect(table.refusal(HOST, { t: "start" })).toBe("not_lobby");
    expect(table.refusal(VIEW, { t: "join", name: "Cy" })).toBe("not_lobby");
    expect(table.refusal(seat(0), { t: "leaveSeat" })).toBe("not_lobby");
  });
});

describe("a room without a big screen", () => {
  const phones = () => {
    const table = testRoom(testCtx(), false);
    for (const name of ["Ann", "Bo", "Cy"])
      table.run(VIEW, { t: "join", name });
    return table;
  };
  /** With these seats gone. */
  const without = (...gone: number[]) =>
    testCtx({ awayFor: (i) => (gone.includes(i) ? 100 : null) });
  const setup = (rev: number) =>
    [
      { t: "addBot" },
      { t: "removeSeat", seat: 2, rev },
      { t: "start" },
    ] as const;

  it("is run by the first person in, and by nobody else", () => {
    const table = phones();
    for (const cmd of setup(table.room.rev)) {
      expect(table.refusal(seat(1), cmd)).toBe("forbidden");
      expect(table.refusal(VIEW, cmd)).toBe("forbidden");
      expect(table.refusal(seat(0), cmd)).toBeNull();
    }
    table.run(seat(0), { t: "leaveSeat" });
    // Everyone has moved up, so this is Bo.
    table.run(seat(0), { t: "addBot" });
    table.run(seat(0), { t: "start" });
    expect(statusOf(table.room)).toBe("playing");
  });

  it("is run by the next one while the first is gone", () => {
    const table = phones();
    for (const cmd of setup(table.room.rev)) {
      expect(table.refusal(seat(1), cmd, without(0))).toBeNull();
      expect(table.refusal(seat(2), cmd, without(0))).toBe("forbidden");
      expect(table.refusal(seat(2), cmd, without(0, 1))).toBeNull();
    }
  });

  it("has no host to become", () => {
    const table = phones();
    expect(table.room).toMatchObject({
      hostTokenHash: null,
      hostRejoinCode: null,
    });
    for (const rejoinCode of ["", "null", "000000"])
      expect(table.refusal(seat(0), { t: "reclaimHost", rejoinCode })).toBe(
        "bad_code",
      );
    const presence = { seats: [true, true, true], hostConnected: false };
    expect(
      roomViewFor(table.room, { kind: "seat", seat: 0 }, presence),
    ).toMatchObject({ tv: false, hostRejoinCode: null });
  });
});

describe("playing", () => {
  const drive = (player: string, to: string, id = "x") =>
    ({ t: "action", id, action: { type: "drive", player, to } }) as const;

  it("lets people play their own seat, in turn", () => {
    const table = onRoad();
    const [first] = way("Denver", "Kansas City");
    const [other] = way("Miami", "Jacksonville");
    expect(table.refusal(seat(1), drive("p0", first!.spot))).toBe("illegal");
    expect(table.refusal(seat(1), drive("p1", other!.spot))).toBe("illegal");
    expect(table.refusal(HOST, drive("p0", first!.spot))).toBe("forbidden");
    expect(table.refusal(VIEW, drive("p0", first!.spot))).toBe("forbidden");
    table.run(seat(0), drive("p0", first!.spot));
    expect(table.room.table!.game.players[0]!.at).toBe(first!.spot);
  });

  it("does something sent twice only once", () => {
    const table = onRoad();
    const [first] = way("Denver", "Kansas City");
    const once = table.run(seat(0), drive("p0", first!.spot, "a"));
    const again = table.run(seat(0), drive("p0", first!.spot, "a"));
    expect(again.room).toBe(once.room);
    expect(again.reply).toEqual({ t: "ack", id: "a" });
  });

  it("drives a route by itself, dot by dot", () => {
    const table = onRoad();
    const plan = way("Denver", "Kansas City");
    table.run(seat(0), {
      t: "route",
      id: "a",
      plan: { from: "Denver", steps: plan },
    });
    expect(table.room.table!.going).toBe(false);
    expect(table.refusal(SYSTEM, { t: "step" })).toBe("illegal");
    table.run(seat(0), { t: "route", id: "b", going: true });
    table.run(SYSTEM, { t: "step" });
    expect(table.room.table!.plans[0]).toEqual(plan.slice(1));
    // This was drawn before the truck moved.
    table.run(seat(0), {
      t: "route",
      id: "c",
      plan: { from: "Denver", steps: plan },
    });
    expect(table.room.table).toMatchObject({ going: false });
    expect(table.room.table!.plans[0]).toEqual(plan.slice(1));
    expect(table.refusal(SYSTEM, { t: "step" })).toBe("illegal");
  });

  it("never turns a truck back to where a late route was drawn", () => {
    const table = onRoad();
    const plan = way("Denver", "Kansas City");
    const drawn = { from: "Denver", steps: plan };
    table.run(seat(0), { t: "route", id: "a", plan: drawn, going: true });
    // From two dots on, the first dot is next to the truck again.
    for (let i = 0; i < 2; i++) table.run(SYSTEM, { t: "step" });
    table.run(seat(0), { t: "route", id: "b", plan: drawn });
    expect(table.room.table!.plans[0]).toEqual(plan.slice(2));

    const other = { from: "Denver", steps: way("Denver", "Cheyenne") };
    expect(table.refusal(seat(0), { t: "route", id: "c", plan: other })).toBe(
      "illegal",
    );
  });

  it("takes a route that is changed and driven in one go", () => {
    const table = onRoad();
    const plan = way("Denver", "Kansas City");
    table.run(seat(0), {
      t: "route",
      id: "a",
      plan: { from: "Denver", steps: plan },
      going: true,
    });
    expect(table.room.table!.going).toBe(true);
    table.run(seat(0), { t: "route", id: "b", going: false });
    expect(table.room.table!.going).toBe(false);
    table.run(seat(0), { t: "route", id: "c", auto: true });
    expect(table.room.table!.auto).toEqual([true, false]);
  });

  it("refuses roads that are not there, and never drives for others", () => {
    const table = onRoad();
    const plan = way("Dallas", "Houston");
    expect(
      table.refusal(seat(0), {
        t: "route",
        id: "a",
        plan: { from: "Denver", steps: plan },
      }),
    ).toBe("illegal");
    const home = way("Miami", "Jacksonville");
    table.run(seat(1), {
      t: "route",
      id: "a",
      plan: { from: "Miami", steps: home },
      going: true,
    });
    expect(table.room.table).toMatchObject({ going: false });
    expect(table.room.table!.plans).toEqual([[], home]);
    expect(table.refusal(HOST, { t: "route", id: "b", auto: true })).toBe(
      "forbidden",
    );
  });

  it("tells a person why a planned purchase did not happen", () => {
    const table = onRoad();
    // Nobody may buy before their first delivery.
    const plan = way("Denver", "Kansas City").map((step, i) =>
      i === 0 ? { ...step, sleep: true, buy: "I-70" } : step,
    );
    table.run(seat(0), {
      t: "route",
      id: "a",
      plan: { from: "Denver", steps: plan },
      going: true,
    });
    const { notice } = table.run(SYSTEM, { t: "step" });
    expect(notice).toMatchObject({ seat: 0, message: expect.any(String) });
    expect(table.room.table!.going).toBe(false);
  });

  it("leaves automatic steps to the server", () => {
    const table = onRoad();
    expect(table.refusal(seat(0), { t: "step" })).toBe("forbidden");
    expect(table.refusal(HOST, { t: "step" })).toBe("forbidden");
  });
});

describe("a bot standing in", () => {
  const away = (ms: number | null) => testCtx({ awayFor: () => ms });
  const on = { t: "standIn", seat: 0, on: true } as const;
  const off = { t: "standIn", seat: 0, on: false } as const;

  it("takes over only from someone who has been gone for a while", () => {
    const table = onRoad();
    expect(table.refusal(seat(1), on, away(null))).toBe("forbidden");
    expect(table.refusal(seat(1), on, away(100))).toBe("too_soon");
    expect(table.refusal(VIEW, on, away(STAND_IN_GRACE_MS))).toBe("forbidden");
    table.run(seat(1), on, away(STAND_IN_GRACE_MS));
    expect(hasStandIn(table.room, 0)).toBe(true);

    const before = table.room.table!.game;
    table.run(SYSTEM, { t: "step" });
    expect(table.room.table!.game).not.toBe(before);
  });

  it("gives the seat back to its person alone", () => {
    const table = onRoad();
    table.run(HOST, on, away(STAND_IN_GRACE_MS));
    const auto = { t: "route", id: "a", auto: true } as const;
    expect(table.refusal(seat(0), auto)).toBe("forbidden");
    expect(table.refusal(seat(1), off)).toBe("forbidden");
    expect(table.refusal(HOST, off)).toBe("forbidden");
    table.run(seat(0), off);
    expect(hasStandIn(table.room, 0)).toBe(false);
    expect(table.refusal(seat(0), auto)).toBeNull();
  });

  it("can be asked for by the person, and never for a bot", () => {
    const table = testRoom();
    table.run(VIEW, { t: "join", name: "Ann" });
    table.run(HOST, { t: "addBot" });
    table.run(HOST, { t: "start" });
    table.run(seat(0), on);
    expect(hasStandIn(table.room, 0)).toBe(true);
    const bot = { t: "standIn", seat: 1, on: false } as const;
    expect(table.refusal(HOST, bot)).toBe("forbidden");
  });
});

describe("coming back on another device", () => {
  it("takes a seat with its code, and turns the old device out", () => {
    const table = onRoad();
    const { rejoinCode, tokenHash } = table.room.seats[1]!;
    const cmd = { t: "reclaimSeat", rejoinCode: rejoinCode! } as const;
    expect(table.refusal(HOST, cmd)).toBe("forbidden");
    const { reply } = table.run(VIEW, cmd);
    expect(reply).toMatchObject({ role: "seat", revokes: tokenHash });
    expect(table.room.seats[1]!.tokenHash).not.toBe(tokenHash);
    for (const wrong of ["", "9999", rejoinCode!.slice(1)])
      expect(table.refusal(VIEW, { t: "reclaimSeat", rejoinCode: wrong })).toBe(
        "bad_code",
      );
  });

  it("takes over as the host with the host code", () => {
    const table = onRoad();
    const { hostRejoinCode, hostTokenHash } = table.room;
    const { reply } = table.run(seat(0), {
      t: "reclaimHost",
      rejoinCode: hostRejoinCode!,
    });
    expect(reply).toMatchObject({ role: "host", revokes: hostTokenHash });
    expect(table.refusal(VIEW, { t: "reclaimHost", rejoinCode: "" })).toBe(
      "bad_code",
    );
  });
});

describe("a room from another version", () => {
  it("is refused, and says so without showing the game", () => {
    const { room } = onRoad();
    const { table } = room;
    const others = [
      { ...room, v: (ROOM_DATA_VERSION + 1) as typeof ROOM_DATA_VERSION },
      { ...room, map: "another" },
      {
        ...room,
        table: { ...table!, game: { ...table!.game, version: 1 as 2 } },
      },
    ];
    for (const other of others) {
      expect(statusOf(other)).toBe("incompatible");
      const changed = testRoom();
      changed.room = other;
      expect(changed.refusal(VIEW, { t: "join", name: "Cy" })).toBe(
        "incompatible",
      );
      const presence = { seats: [true, true], hostConnected: true };
      const view = roomViewFor(other, { kind: "seat", seat: 0 }, presence);
      expect(view).toMatchObject({ status: "incompatible", game: null });
    }
  });
});

describe("what each device gets to know", () => {
  const presence = { seats: [true, false], hostConnected: true };

  it("has no secrets of the game or of others", () => {
    const table = onRoad();
    const plan = way("Denver", "Kansas City");
    table.run(seat(0), {
      t: "route",
      id: "a",
      plan: { from: "Denver", steps: plan },
    });
    const { room } = table;
    const mine = roomViewFor(room, { kind: "seat", seat: 0 }, presence);
    const other = roomViewFor(room, { kind: "seat", seat: 1 }, presence);
    const tv = roomViewFor(room, { kind: "host" }, presence);
    const guest = roomViewFor(room, { kind: "view" }, presence);

    expect(mine.you).toMatchObject({ seat: 0, plan, going: false });
    expect(other.you).toMatchObject({ seat: 1, plan: [] });
    expect(tv.you).toBeNull();
    expect(tv.hostRejoinCode).toBe(room.hostRejoinCode);
    expect(guest.hostRejoinCode).toBeNull();
    for (const view of [mine, other, tv, guest]) {
      expect(view.game).toMatchObject({ seed: 0, rng: 0 });
      const text = JSON.stringify(view);
      for (const { tokenHash } of room.seats)
        expect(text).not.toContain(tokenHash);
      expect(text).not.toContain(room.hostTokenHash);
    }
    expect(JSON.stringify([other, tv, guest])).not.toContain('"spot"');
    expect(mine.game!.players.map(({ bot }) => bot === null)).toEqual([
      true,
      false,
    ]);
    expect(tv.game!.players.every(({ bot }) => bot !== null)).toBe(true);
  });

  it("shows who is gone, and leaves nothing to press during a stand-in", () => {
    const table = onRoad();
    table.run(seat(0), { t: "standIn", seat: 0, on: true });
    const view = roomViewFor(table.room, { kind: "seat", seat: 0 }, presence);
    expect(view.seats).toEqual([
      { name: "Ann", kind: "human", connected: true, standIn: true },
      { name: "Bo", kind: "human", connected: false, standIn: false },
    ]);
    expect(view.game!.players[0]!.bot).not.toBeNull();
  });
});
