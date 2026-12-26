import { describe, expect, it } from "vitest";
import { applyAction, waysBetween } from "../engine/index.ts";
import { inTurn, newGame, soldOut } from "../engine/testUtils.ts";
import { withLeg } from "./plan.ts";
import { tokensFor, type Selection, type Token } from "./tokens.ts";

const spot = (id: string): Selection => ({ kind: "spot", spot: id });
const kinds = (tokens: Token[]) => tokens.map(({ kind }) => kind);
const plan = withLeg([], waysBetween("Denver", "Kansas City")[0]!.path);

describe("setup", () => {
  it("offers to start in a city that was tapped", () => {
    const game = newGame();
    expect(tokensFor(game, null, [])).toEqual([]);
    const [token] = tokensFor(game, spot("Denver"), []);
    expect(token).toMatchObject({ kind: "start", at: "Denver" });
    expect(tokensFor(game, spot("Limon"), [])).toEqual([]);
  });
});

describe("on the road", () => {
  const game = inTurn(["Denver", "Miami"]);

  it("shows nothing until something is tapped", () => {
    expect(tokensFor(game, null, [])).toEqual([]);
    expect(tokensFor(game, null, plan)).toEqual([]);
  });

  it("offers the job where the truck is, unless one is on board", () => {
    expect(kinds(tokensFor(game, spot("Denver"), []))).toEqual(["pickUp"]);
    const job = { from: "Miami", to: "Boston", pay: 1 };
    const loaded = inTurn(["Denver", "Miami"], { players: [{ job }] });
    expect(tokensFor(loaded, spot("Denver"), [])).toEqual([]);
  });

  it("offers each highway to a place, and picks none of them", () => {
    const ways = tokensFor(game, spot("Kansas City"), []).filter(
      ({ kind }) => kind === "way",
    );
    expect(ways).toHaveLength(waysBetween("Denver", "Kansas City").length);
    expect(ways[0]).toMatchObject({ highways: ["I-70"] });
  });

  it("offers nothing to a place no single highway goes to", () => {
    expect(tokensFor(game, spot("Miami"), [])).toEqual([]);
  });

  it("goes on from the end of the route", () => {
    const tokens = tokensFor(game, spot("St. Louis"), plan);
    expect(tokens.at(-1)).toMatchObject({
      kind: "way",
      path: waysBetween("Kansas City", "St. Louis")[0]!.path,
    });
  });

  it("offers to sleep or stop at places on the route", () => {
    const middle = tokensFor(game, spot(plan[3]!.spot), plan);
    expect(kinds(middle)).toEqual(["sleep", "cut"]);
    const end = tokensFor(game, spot("Kansas City"), plan);
    expect(kinds(end)).toEqual(["sleep"]);
  });

  it("sells highways only after a delivery", () => {
    const highway: Selection = { kind: "highway", highway: "I-80" };
    expect(tokensFor(game, highway, [])).toEqual([]);
    const buying = inTurn(["Denver", "Miami"], { phase: { buys: 1 } });
    const token = tokensFor(buying, highway, []).at(-1)!;
    expect(token).toMatchObject({ kind: "buy", highway: "I-80", why: null });
    const poor = inTurn(["Denver", "Miami"], {
      phase: { buys: 1 },
      players: [{ cash: 5 }],
    });
    expect(tokensFor(poor, highway, []).at(-1)).toMatchObject({
      why: expect.stringContaining("need"),
    });
  });

  it("offers a cannonball run once all is sold", () => {
    const late = inTurn(["New York", "Miami"], { game: { owners: soldOut() } });
    expect(kinds(tokensFor(late, spot("New York"), []))).toEqual([
      "pickUp",
      "startRun",
    ]);
  });

  it("offers a bot's turn to nobody", () => {
    const bot = inTurn(["Denver", "Miami"], { players: [{ bot: "gearhead" }] });
    expect(tokensFor(bot, spot("Kansas City"), [])).toEqual([]);
  });
});

it("only holds actions the engine allows, or says why not", () => {
  const game = inTurn(["Chicago", "Miami"], { phase: { buys: 1 } });
  for (const at of ["Chicago", "Denver", "Cleveland", "Limon"])
    for (const token of tokensFor(game, spot(at), [])) {
      const action = "action" in token ? token.action : null;
      const why = "why" in token ? token.why : null;
      const error = action && applyAction(game, action).error;
      expect(error?.message ?? null).toBe(why);
    }
});
