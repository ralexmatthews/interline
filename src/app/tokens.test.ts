import { describe, expect, it } from "vitest";
import { applyAction, waysBetween } from "../engine/index.ts";
import { inTurn, newGame, soldOut } from "../engine/testUtils.ts";
import { withBuy, withLeg } from "./plan.ts";
import { buysHere, tokensFor, type Selection, type Token } from "./tokens.ts";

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
    const offers = tokensFor(game, spot("Denver"), []);
    expect(kinds(offers)).toEqual(["pickUp", "buy", "buy", "buy"]);
    const job = { from: "Miami", to: "Boston", pay: 1 };
    const loaded = inTurn(["Denver", "Miami"], { players: [{ job }] });
    expect(kinds(tokensFor(loaded, spot("Denver"), []))).not.toContain(
      "pickUp",
    );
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
    expect(kinds(middle)).toEqual(["sleep", "planBuy", "cut"]);
    const end = tokensFor(game, spot("Kansas City"), plan);
    expect(kinds(end)).toEqual(["sleep", "planBuy", "planBuy", "planBuy"]);
  });

  it("sells a highway where the truck is on it", () => {
    const highway = (id: string): Selection => ({
      kind: "highway",
      highway: id,
    });
    expect(tokensFor(game, highway("I-80"), [])).toEqual([]);
    const [token] = tokensFor(game, highway("I-70"), []);
    expect(token).toMatchObject({ kind: "buy", at: "Denver", why: null });
    const bought = inTurn(["Denver", "Miami"], {
      phase: { left: 0, bought: true },
    });
    expect(tokensFor(bought, highway("I-70"), [])).toEqual([]);
    const poor = inTurn(["Denver", "Miami"], { players: [{ cash: 5 }] });
    expect(tokensFor(poor, highway("I-70"), [])[0]).toMatchObject({
      why: expect.stringContaining("need"),
    });
    expect(buysHere(poor)).toEqual([]);
    expect(buysHere(game)).toHaveLength(4);
  });

  it("sells nothing before the first delivery, but plans for after it", () => {
    const { spot: end } = plan.at(-1)!;
    const job = { from: "Miami", to: end, pay: 1 };
    const early = inTurn(["Denver", "Miami"], {
      rules: { jobsBeforeBuying: 1 },
      players: [{ job }],
    });
    const here = kinds(tokensFor(early, spot("Denver"), []));
    expect(here).not.toContain("buy");
    const highway: Selection = { kind: "highway", highway: "I-70" };
    expect(tokensFor(early, highway, [])).toEqual([]);
    const onWay = kinds(tokensFor(early, spot(plan[3]!.spot), plan));
    expect(onWay).toEqual(["sleep", "cut"]);
    expect(kinds(tokensFor(early, spot(end), plan))).toContain("planBuy");
  });

  it("plans to buy at a place on the route, or takes it back", () => {
    const at = plan[3]!.spot;
    const [, offer] = tokensFor(game, spot(at), plan);
    expect(offer).toMatchObject({ kind: "planBuy", highway: "I-70" });
    const planned = withBuy(plan, 3, "I-70");
    const [token] = tokensFor(game, spot(at), planned);
    expect(token).toMatchObject({ kind: "planBuy", planned: true });
    expect(kinds(tokensFor(game, spot(at), planned))).not.toContain("sleep");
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
  const game = inTurn(["Chicago", "Miami"]);
  for (const at of ["Chicago", "Denver", "Cleveland", "Limon"])
    for (const token of tokensFor(game, spot(at), [])) {
      const action = "action" in token ? token.action : null;
      const why = "why" in token ? token.why : null;
      const error = action && applyAction(game, action).error;
      expect(error?.message ?? null).toBe(why);
    }
});
