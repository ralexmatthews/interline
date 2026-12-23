import { describe, expect, it } from "vitest";
import type { GameChange, Ticket } from "../engine/index.ts";
import { inTurn, trackId } from "../engine/testUtils.ts";
import {
  describeChange,
  listOf,
  money,
  newestFirst,
  plural,
} from "./describe.ts";

const state = inTurn(["Dallas", "Chicago", "Boston", "Denver"]);
state.players[0]!.name = "Ann";
state.players[1]!.name = "Bo";
const ticket: Ticket = {
  id: 1,
  from: "Dallas",
  to: "Chicago",
  spaces: 9,
  payout: 1800,
};
const track = trackId("Dallas", "Houston");
const p0 = { player: "p0" } as const;

describe("the log", () => {
  it.each<[GameChange, string]>([
    [{ kind: "home", ...p0, city: "Dallas" }, "Ann starts in Dallas"],
    [{ kind: "starter", ...p0, track }, "Ann places Dallas–Houston"],
    [
      { kind: "starterSkipped", ...p0 },
      "Ann has no starter track within reach and skips",
    ],
    [
      { kind: "toll", from: "p0", to: "p1", amount: 100 },
      "Ann pays Bo a $100 toll",
    ],
    [
      { kind: "delivered", ...p0, ticket },
      "Ann delivers Dallas to Chicago for $1,800",
    ],
    [{ kind: "claimed", ...p0, ticket }, "Ann claims Dallas to Chicago"],
    [
      { kind: "built", ...p0, track, cost: 400, grant: 0 },
      "Ann builds Dallas–Houston for $400",
    ],
    [
      { kind: "built", ...p0, track, cost: 400, grant: 600 },
      "Ann builds Dallas–Houston for $400 and gets a $600 land grant",
    ],
    [
      { kind: "upgraded", ...p0, upgrade: "crew", cost: 1000 },
      "Ann buys a second construction crew for $1,000",
    ],
    [
      { kind: "upgraded", ...p0, upgrade: "slot", cost: 750 },
      "Ann buys another cargo slot for $750",
    ],
    [
      { kind: "upgraded", ...p0, upgrade: "speed", cost: 1000 },
      "Ann buys a faster train for $1,000",
    ],
    [
      { kind: "spike", ...p0, finalRound: 9 },
      "Ann drives the Golden Spike. Round 9 is the last.",
    ],
    [
      { kind: "loaded", ...p0, city: "Pittsburgh", cargo: "coal" },
      "Ann loads coal in Pittsburgh",
    ],
    [
      {
        kind: "filled",
        ...p0,
        city: "Omaha",
        order: { cargo: "coal", loads: 2 },
        pay: 1000,
      },
      "Ann delivers 2 loads of coal to Omaha for $1,000",
    ],
    [
      {
        kind: "filled",
        ...p0,
        city: "Omaha",
        order: { cargo: "logs", loads: 1 },
        pay: 400,
      },
      "Ann delivers 1 load of logs to Omaha for $400",
    ],
    [
      { kind: "dumped", ...p0, cargo: "coal" },
      "Ann throws away 1 load of coal",
    ],
    [
      { kind: "connected", ...p0, region: "Great Lakes" },
      "Ann connects Great Lakes and gets 2 loads a turn from its cities",
    ],
    [
      { kind: "connected", ...p0, region: "Heartland" },
      "Ann connects Heartland and gets double pay for logs",
    ],
    [{ kind: "turn", ...p0, round: 3 }, "Round 3: Ann"],
    [{ kind: "gameOver", winners: ["p0"] }, "Ann wins"],
    [{ kind: "gameOver", winners: ["p0", "p1"] }, "Ann and Bo share the win"],
  ])("says %o", (change, text) => {
    expect(describeChange(change, state)).toBe(text);
  });

  it("writes money, counts and lists plainly", () => {
    expect(money(12500)).toBe("$12,500");
    expect(plural(1, "space")).toBe("1 space");
    expect(plural(3, "space")).toBe("3 spaces");
    expect(plural(2, "city", "cities")).toBe("2 cities");
    expect(listOf(["a"])).toBe("a");
    expect(listOf(["a", "b", "c"])).toBe("a, b and c");
  });
});

describe("the order of the log", () => {
  it("puts each turn's heading above its own entries, newest first", () => {
    const changes: GameChange[] = [
      { kind: "home", ...p0, city: "Dallas" },
      { kind: "turn", ...p0, round: 1 },
      { kind: "claimed", ...p0, ticket },
      { kind: "delivered", ...p0, ticket },
      { kind: "turn", player: "p1", round: 1 },
      { kind: "claimed", player: "p1", ticket },
    ];
    const log = changes.map((change, id) => ({ id, round: 1, change }));
    expect(newestFirst(log).map(({ id }) => id)).toEqual([4, 5, 1, 3, 2, 0]);
  });
});
