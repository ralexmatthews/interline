import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waysBetween, type GameState } from "../engine/index.ts";
import { inTurn } from "../engine/testUtils.ts";
import type { OwnSeat, RoomView, SeatMsg } from "../net/protocol.ts";
import { redact } from "../net/redact.ts";
import { lobby } from "../net/testing.ts";
import { ANSWER_MS, createOnlineGame } from "./onlineGame.ts";
import { withLeg, type Plan } from "./plan.ts";
import type { LogEntry } from "./save.ts";

const way = waysBetween("Denver", "Kansas City")[0]!.path;
const plan = withLeg([], way);
const game = inTurn(["Denver", "Miami"]);

/** Seat 0 of a room where it is their turn. */
function setup(own: Partial<OwnSeat> = {}) {
  const sent: SeatMsg[] = [];
  let here = true;
  let ids = 0;
  const online = createOnlineGame({
    send: (msg) => {
      if (here) sent.push(structuredClone(msg));
      return here;
    },
    newId: () => `${++ids}`,
    leave: vi.fn<() => void>(),
  });
  const you: OwnSeat = {
    seat: 0,
    rejoinCode: "1234",
    plan: [],
    auto: false,
    going: false,
    ...own,
  };
  // The connection keeps the same object while the game is the same.
  const seen = new Map<GameState, GameState>();
  const see = (state: GameState): GameState => {
    if (!seen.has(state)) seen.set(state, redact(state, 0));
    return seen.get(state)!;
  };
  const room = (edit: Partial<OwnSeat> = {}, state = game): RoomView =>
    lobby({
      status: "playing",
      game: see(state),
      you: { ...you, ...edit },
    });
  online.receive(room(), [], true);
  return {
    ...online,
    get: online.store.getState,
    sent,
    room,
    /** What the server says next. */
    hear: (edit?: Partial<OwnSeat>, state?: GameState, log?: LogEntry[]) =>
      online.receive(room(edit, state), log ?? [], false),
    connect: (on: boolean) => {
      here = on;
      if (on) online.receive(room(), [], true);
    },
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("routes", () => {
  it("change at once, and wait their turn to be sent", () => {
    const { get, sent, accepted, hear } = setup();
    get().addLeg(way);
    expect(get().plans[0]).toEqual(plan);
    expect(sent).toEqual([
      {
        t: "route",
        id: "1",
        plan: { from: "Denver", steps: plan },
        going: false,
      },
    ]);
    // These two go together, as nothing has been answered yet.
    get().setAuto(0, true);
    get().startGo();
    expect(get()).toMatchObject({ auto: [true, false], going: true });
    expect(sent).toHaveLength(1);
    // Something else changed the room, but not this route yet.
    hear();
    expect(get()).toMatchObject({ going: true });
    expect(get().plans[0]).toEqual(plan);
    hear({ plan });
    accepted("1");
    expect(sent[1]).toEqual({ t: "route", id: "3", auto: true, going: true });
    expect(get()).toMatchObject({ auto: [true, false], going: true });
    hear({ plan: plan.slice(1), auto: true, going: true });
    accepted("3");
    expect(get().plans[0]).toEqual(plan.slice(1));
    hear({ plan: plan.slice(2), auto: true, going: true });
    expect(get().plans[0]).toEqual(plan.slice(2));
  });

  it("can be driven right away, in place of the last one", () => {
    const { get, sent, accepted, hear } = setup({ plan });
    const short = way.slice(0, 2);
    get().driveTo(short);
    const steps = withLeg([], short);
    expect(get()).toMatchObject({ going: true, plans: [steps, []] });
    hear({ plan: steps });
    accepted("1");
    expect(sent).toMatchObject([
      { plan: { from: "Denver", steps }, going: false },
      { going: true },
    ]);
    expect(get().going).toBe(true);
  });

  it("go back to what the server has when it refuses", () => {
    const { get, sent, refused } = setup();
    get().addLeg(way);
    get().startGo();
    refused("1", "Not from here");
    expect(get()).toMatchObject({
      plans: [[], []],
      going: false,
      notice: "Not from here",
    });
    expect(sent).toHaveLength(1);
  });

  it("are for the person whose turn it is, and their own seat", () => {
    const { get, sent, hear } = setup();
    get().setAuto(1, true);
    hear({}, { ...game, current: 1 });
    get().addLeg(way);
    get().startGo();
    expect(sent).toEqual([]);
    expect(get()).toMatchObject({ plans: [[], []], auto: [false, false] });
  });

  it("stop when a person does something else", () => {
    const { get, sent, accepted } = setup({ plan, going: true });
    expect(get().going).toBe(true);
    get().select(null);
    expect(get().going).toBe(false);
    accepted(sent[0]!.id);
    expect(sent).toEqual([{ t: "route", id: "1", going: false }]);
  });
});

describe("actions", () => {
  const drive = { type: "drive", player: "p0", to: way[0]! } as const;

  it("are checked here first, and sent one at a time", () => {
    const { get, sent, accepted } = setup();
    const far = { ...drive, to: "Miami" };
    expect(get().act(far)).toBe(false);
    expect(get().notice).not.toBeNull();
    expect(sent).toEqual([]);
    expect(get().act(drive)).toBe(true);
    expect(get().notice).toBeNull();
    // As with a double tap.
    expect(get().act(drive)).toBe(false);
    expect(sent).toEqual([{ t: "action", id: "1", action: drive }]);
    accepted("1");
    expect(get().act(drive)).toBe(true);
  });

  it("stop the truck before anything else", () => {
    const { get, sent, accepted } = setup({ plan, going: true });
    get().act(drive);
    accepted("1");
    expect(sent.map(({ t }) => t)).toEqual(["route", "action"]);
  });

  it("are sent again with the same id after a lost connection", () => {
    const { get, sent, connect, accepted } = setup();
    get().act(drive);
    connect(false);
    connect(true);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    accepted("1");
    connect(true);
    expect(sent).toHaveLength(2);
  });

  it("wait for the connection to be back", () => {
    const { get, sent, connect } = setup();
    connect(false);
    get().act(drive);
    vi.advanceTimersByTime(60_000);
    expect(sent).toEqual([]);
    connect(true);
    expect(sent).toHaveLength(1);
  });

  it("can be tried again when there is no answer", () => {
    const { get, sent } = setup();
    get().act(drive);
    vi.advanceTimersByTime(ANSWER_MS);
    expect(get().notice).toContain("did not answer");
    get().act(drive);
    expect(sent.map(({ id }) => id)).toEqual(["1", "2"]);
  });
});

describe("what happens in the room", () => {
  const sold: LogEntry = { id: 0, day: 1, event: { kind: "soldOut" } };
  const next = { ...game, day: game.day + 1 };

  it("shows as news once, also if it came while away", () => {
    const { get, receive, room, hear } = setup();
    hear({}, next, [sold]);
    expect(get()).toMatchObject({ news: [{ kind: "soldOut" }], log: [sold] });
    get().nextNews();
    const over: LogEntry = {
      id: 1,
      day: 1,
      event: { kind: "runStarted", player: "p1", to: "New York" },
    };
    receive(room({}, { ...next, day: 9 }), [sold, over], true);
    expect(get().news).toEqual([over.event]);
    expect(get().log).toEqual([sold, over]);
  });

  it("shows where this person's new job goes, but not a rival's", () => {
    const { get, hear } = setup();
    const job = game.jobs.Denver!;
    const took = (id: number, player: string): LogEntry => ({
      id,
      day: 1,
      event: { kind: "pickedUp", player, job },
    });
    hear({}, next, [took(0, "p0")]);
    const { from, to } = job;
    expect(get().selection).toEqual({ kind: "trip", from, to });
    get().select(null);
    hear({}, { ...game, current: 1 });
    hear({}, { ...game, current: 1, day: 7 }, [took(1, "p1")]);
    expect(get().selection).toBeNull();
  });

  it("is not news to someone who has only just come", () => {
    const { get, reset, receive, room } = setup();
    reset();
    expect(get().game).toBeNull();
    receive(room(), [sold], true);
    expect(get()).toMatchObject({ news: [], floats: [], log: [sold] });
  });

  it("leaves open what is open while others play", () => {
    const { get, hear } = setup();
    const theirs: Plan = [];
    hear({ plan: theirs }, { ...game, current: 1 });
    get().openSheet("jobs");
    get().select({ kind: "spot", spot: "Denver" });
    hear({}, { ...game, current: 1, day: 5 }, [
      {
        id: 0,
        day: 5,
        event: { kind: "pickedUp", player: "p1", job: game.jobs.Miami! },
      },
    ]);
    hear({}, { ...game, day: 6 });
    expect(get().sheet).toBe("jobs");
    expect(get().selection).not.toBeNull();
  });

  it("ends with the score", () => {
    const { get, hear, reset, receive, room } = setup();
    const over = {
      ...game,
      phase: { kind: "gameOver" as const, winners: ["p1"] },
    };
    hear({}, over);
    expect(get().sheet).toBe("score");
    reset();
    receive(room({}, over), [], true);
    expect(get().sheet).toBe("score");
  });

  it("can have a message for this person", () => {
    const { get, notify, hear } = setup();
    notify("Too dear");
    hear();
    expect(get().notice).toBe("Too dear");
    hear({}, next);
    expect(get().notice).toBeNull();
  });
});
