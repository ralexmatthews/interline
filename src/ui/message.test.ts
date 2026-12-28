import { describe, expect, it } from "vitest";
import { withBuy, withLeg } from "../app/plan.ts";
import { waysBetween } from "../engine/index.ts";
import { inTurn, newGame, soldOut } from "../engine/testUtils.ts";
import { messageFor } from "./message.ts";

const nothing = { selection: null, plan: [], log: [] };
const spot = (id: string) => ({ kind: "spot" as const, spot: id });
const plan = withLeg([], waysBetween("Denver", "Kansas City")[0]!.path);
const game = inTurn(["Denver", "Miami"]);

describe("the message", () => {
  it("tells about places while others still pick, before there are jobs", () => {
    const start = newGame();
    const players = start.players.map((player, seat) =>
      seat === 0
        ? { ...player, at: "Denver" }
        : { ...player, bot: "elsewhere" as const },
    );
    const picking = { ...start, players, current: 1 };
    const look = { ...nothing, seat: 0 };
    expect(messageFor(picking, look)).toBe("P1 is picking a city to start in.");
    const about = { ...look, selection: spot("Chicago") };
    expect(messageFor(picking, about)).toMatch(/^Chicago, .* from your truck/);
    expect(messageFor(picking, about)).not.toMatch(/Job/);
  });

  it("asks for a city to start in, then tells about it", () => {
    expect(messageFor(newGame(), nothing)).toMatch(/P0, you go first: tap/);
    expect(messageFor(newGame(2, 1, {}, 1), nothing)).toMatch(/P1, you go/);
    const second = { ...newGame(), current: 1 };
    expect(messageFor(second, nothing)).toMatch(/P1, tap the city/);
    const about = { ...nothing, selection: spot("Denver") };
    expect(messageFor(newGame(), about)).toMatch(
      /^Denver, on I-25, I-70 and I-76 West\.$/,
    );
    const dot = { ...nothing, selection: spot("Limon") };
    expect(messageFor(newGame(), dot)).toBe("Trucks start in a city.");
  });

  it("tells how far a place is and what its job pays", () => {
    const text = messageFor(game, { ...nothing, selection: spot("St. Louis") });
    expect(text).toMatch(/17 dots from your truck\. Job to .*pays \$/);
    expect(text).not.toMatch(/No single highway/);
  });

  it("says when no single highway goes there, without naming a way", () => {
    const text = messageFor(game, { ...nothing, selection: spot("Miami") });
    expect(text).toMatch(/goes there from Denver: plan a route/);
    const drawing = { ...nothing, plan, planning: true };
    expect(messageFor(game, { ...drawing, selection: spot("Miami") })).toMatch(
      /goes there from Kansas City: pick a place on the way/,
    );
  });

  it("helps to draw a route", () => {
    const drawing = { ...nothing, planning: true };
    expect(messageFor(game, drawing)).toMatch(/build your route/);
    expect(messageFor(game, { ...drawing, plan })).toMatch(
      /^Your route is 12 dots .* sleep or buy there\.$/,
    );
  });

  it("tells where the job here goes, before it is taken", () => {
    const { to } = game.jobs.Denver!;
    const selection = { kind: "trip", from: "Denver", to } as const;
    expect(messageFor(game, { ...nothing, selection })).toMatch(
      new RegExp(`^This job goes from Denver to ${to}, .* pays \\$`),
    );
  });

  it("tells where the job that was just taken goes", () => {
    const selection = { kind: "trip", from: "Denver", to: "Tulsa" } as const;
    const job = { from: "Denver", to: "Tulsa", pay: 9000 };
    const loaded = inTurn(["Denver", "Miami"], { players: [{ job }] });
    expect(messageFor(loaded, { ...nothing, selection })).toMatch(
      /^You are hauling from Denver to Tulsa for \$9,000/,
    );
  });

  it("tells of the job in the city the truck is in", () => {
    expect(messageFor(game, nothing)).toMatch(/take the one here/);
    const run = inTurn(["New York", "Miami"], { game: { owners: soldOut() } });
    expect(messageFor(run, nothing)).toMatch(/Tap New York to start/);
  });

  it("still tells of the job here when the driving is done", () => {
    const parked = inTurn(["Denver", "Miami"], { phase: { left: 0 } });
    expect(messageFor(parked, nothing)).toMatch(/still take the job here/);
    const job = { from: "Miami", to: "Boston", pay: 1 };
    const loaded = {
      ...parked,
      players: parked.players.with(0, { ...parked.players[0]!, job }),
    };
    expect(messageFor(loaded, nothing)).toMatch(/Buy something here/);
    const bought = { ...loaded, phase: { ...loaded.phase, bought: true } };
    expect(messageFor(bought as typeof loaded, nothing)).toMatch(/^Bought!/);
  });

  it("adds up the route", () => {
    expect(messageFor(game, { ...nothing, plan })).toBe(
      "Your route is 12 dots and ends in Kansas City on day 2. 1 night on the way: $3,000.",
    );
    const mine = { ...game, owners: { "I-70": "p0" } };
    expect(messageFor(mine, { ...nothing, plan })).toMatch(/way: free\.$/);
  });

  it("adds up what the route buys", () => {
    const buying = withBuy(plan, 3, "I-70");
    expect(messageFor(game, { ...nothing, plan: buying })).toMatch(
      /way: free\. You buy I-70 for \$29,000\.$/,
    );
  });

  it("tells who owns a highway, or its price", () => {
    const selection = { kind: "highway" as const, highway: "I-70" };
    expect(messageFor(game, { ...nothing, selection })).toMatch(
      /^I-70: 45 dots, meets 21 highways\. For sale at \$/,
    );
    const sold = { ...game, owners: { "I-70": "p1" } };
    expect(messageFor(sold, { ...nothing, selection })).toMatch(/by P1\.$/);
  });

  it("tells what a bot just did", () => {
    const bots = inTurn(["Denver", "Miami"], {
      players: [{ bot: "gearhead" }],
    });
    expect(messageFor(bots, nothing)).toBe("P0 is driving.");
    const event = { kind: "night", player: "p1", highway: "I-95" } as const;
    const log = [{ id: 0, day: 1, event: { ...event, to: null, paid: 3000 } }];
    expect(messageFor(bots, { ...nothing, log })).toBe(
      "P1 sleeps on I-95 and pays the bank $3,000.",
    );
  });

  it("points at the cannonball run once all is sold", () => {
    const late = { ...game, owners: soldOut() };
    expect(messageFor(late, nothing)).toMatch(/cannonball run from/);
  });
});
