import { describe, expect, it } from "vitest";
import { playGame } from "../bots/play.ts";
import { changesBetween, type GameChange } from "./changes.ts";
import { boardOf } from "./network.ts";
import {
  inTurn,
  must,
  newGame,
  trackId,
  withCargo,
  withOffer,
  withOrder,
} from "./testUtils.ts";
import type { Action, GameState, Upgrade } from "./types.ts";

const after = (state: GameState, action: Action): GameChange[] =>
  changesBetween(state, must(state, action));

const p0 = { player: "p0" } as const;

describe("changesBetween", () => {
  it("reports a home and a starter track", () => {
    let state = newGame();
    const home = { type: "chooseHome", ...p0, city: "Dallas" } as const;
    expect(after(state, home)).toStrictEqual([
      { kind: "home", player: "p0", city: "Dallas" },
    ]);
    state = must(state, home);
    state = must(state, { type: "chooseHome", player: "p1", city: "Chicago" });
    const track = trackId("Dallas", "Houston");
    expect(after(state, { type: "placeStarter", ...p0, track })).toStrictEqual([
      { kind: "starter", player: "p0", track },
    ]);
  });

  it("reports skipped starter picks and the first turn", () => {
    let state = newGame();
    state = must(state, { type: "chooseHome", ...p0, city: "Dallas" });
    state = must(state, { type: "chooseHome", player: "p1", city: "Chicago" });
    const track = trackId("Dallas", "Houston");
    for (const { id } of boardOf(state).tracks.values())
      if (id !== track) state.owners[id] = "p1";
    expect(after(state, { type: "placeStarter", ...p0, track })).toStrictEqual([
      { kind: "starter", player: "p0", track },
      { kind: "starterSkipped", player: "p1" },
      { kind: "starterSkipped", player: "p1" },
      { kind: "starterSkipped", player: "p0" },
      { kind: "starterSkipped", player: "p0" },
      { kind: "starterSkipped", player: "p1" },
      { kind: "turn", player: "p0", round: 1 },
    ]);
  });

  it("reports a toll and who got it", () => {
    const state = inTurn(["Dallas", "Chicago"], {
      own: [[], [["Dallas", "Houston"]]],
    });
    const track = trackId("Dallas", "Houston");
    expect(
      after(state, { type: "move", ...p0, train: 0, track }),
    ).toStrictEqual([{ kind: "toll", from: "p0", to: "p1", amount: 100 }]);
  });

  it("reports a claim, then both deliveries on arrival", () => {
    let state = inTurn(["Dallas", "Chicago"], {
      own: [[["Dallas", "Houston"]]],
    });
    const tickets = [1, 2].map(() => {
      const offer = withOffer(state, "Dallas", "Houston");
      const claim = {
        type: "claim",
        ...p0,
        train: 0,
        ticket: offer.ticket.id,
      } as const;
      expect(after(offer.state, claim)).toStrictEqual([
        { kind: "claimed", player: "p0", ticket: offer.ticket },
      ]);
      state = must(offer.state, claim);
      return offer.ticket;
    });
    const track = trackId("Dallas", "Houston");
    expect(
      after(state, { type: "move", ...p0, train: 0, track }),
    ).toStrictEqual(
      tickets.map((ticket) => ({ kind: "delivered", player: "p0", ticket })),
    );
  });

  it("reports a build with its cost and land grant", () => {
    const track = trackId("Dallas", "Houston");
    expect(
      after(inTurn(["Dallas", "Chicago"]), { type: "build", ...p0, track }),
    ).toStrictEqual([
      { kind: "built", player: "p0", track, cost: 400, grant: 600 },
    ]);
  });

  it("reports a load, a delivery and a load thrown away", () => {
    let state = inTurn(["St. Louis", "Chicago"]);
    state = withOrder(state, "St. Louis", "coal", 1);
    state = withCargo(state, 0, 0, ["coal"]);
    const load = { type: "load", ...p0, train: 0 } as const;
    expect(after(state, load)).toStrictEqual([
      { kind: "loaded", player: "p0", city: "St. Louis", cargo: "logs" },
    ]);
    const deliver = { type: "deliver", ...p0, train: 0 } as const;
    expect(after(state, deliver)).toStrictEqual([
      {
        kind: "filled",
        player: "p0",
        city: "St. Louis",
        order: { cargo: "coal", loads: 1 },
        pay: 400,
      },
    ]);
    const dump = { type: "dump", ...p0, train: 0, cargo: "coal" } as const;
    expect(after(state, dump)).toStrictEqual([
      { kind: "dumped", player: "p0", cargo: "coal" },
    ]);
  });

  const gulfButOne: [string, string][] = [
    ["New Orleans", "Jackson"],
    ["New Orleans", "Mobile"],
    ["Mobile", "Birmingham"],
    ["Jackson", "Little Rock"],
  ];
  const last = trackId("Little Rock", "Memphis");

  it("reports a region connected by building", () => {
    const state = inTurn(["New Orleans", "Chicago"], { own: [gulfButOne] });
    state.players[0]!.trains[0]!.position = {
      at: "city",
      city: "Little Rock",
    };
    expect(
      after(state, { type: "build", ...p0, track: last }).at(-1),
    ).toStrictEqual({ kind: "connected", player: "p0", region: "Gulf" });
  });

  it("reports a region connected by a starter track", () => {
    const state = inTurn(["New Orleans", "Chicago"], { own: [gulfButOne] });
    state.round = 0;
    state.phase = { kind: "starterTrack", pick: 0 };
    expect(
      after(state, { type: "placeStarter", ...p0, track: last }),
    ).toContainEqual({ kind: "connected", player: "p0", region: "Gulf" });
  });

  it.each<[Upgrade, number]>([
    ["speed", 1000],
    ["slot", 750],
    ["crew", 1000],
    ["train", 3500],
  ])("reports a %s upgrade", (upgrade, cost) => {
    const state = inTurn(["Dallas", "Chicago"], { cash: [5000] });
    expect(
      after(state, { type: "upgrade", ...p0, train: 0, upgrade }),
    ).toStrictEqual([{ kind: "upgraded", player: "p0", upgrade, cost }]);
  });

  it("reports a new turn, and the end", () => {
    const state = inTurn(["Dallas", "Chicago"], { round: 20 });
    state.finalRound = 20;
    const end = { type: "endTurn", ...p0 } as const;
    expect(after(state, end)).toStrictEqual([
      { kind: "turn", player: "p1", round: 20 },
    ]);
    expect(
      after(must(state, end), { type: "endTurn", player: "p1" }),
    ).toStrictEqual([{ kind: "gameOver", winners: ["p0", "p1"] }]);
  });

  it("reports nothing for a move on your own track", () => {
    const state = inTurn(["Dallas", "Chicago"], {
      own: [[["Dallas", "Houston"]]],
    });
    const track = trackId("Dallas", "Houston");
    expect(
      after(state, { type: "move", ...p0, train: 0, track }),
    ).toStrictEqual([]);
  });
});

describe("the changes in a full game", () => {
  it.each([2, 3, 4, 5, 6])(
    "explain all the money, %i players",
    (players) => {
      const money = new Map<string, number>();
      const add = (player: string, amount: number) =>
        money.set(player, (money.get(player) ?? 0) + amount);
      const filled = new Map<string, number>();
      const seen = new Set<string>();
      let before: GameState | null = null;
      const styles = [
        "roamer",
        "sprawler",
        "homebody",
        "hauler",
        "specialist",
        "roamer",
      ] as const;
      const { final } = playGame({
        seed: players,
        styles: styles.slice(0, players),
        onState: (state) => {
          for (const change of before ? changesBetween(before, state) : []) {
            seen.add(change.kind);
            switch (change.kind) {
              case "toll":
                add(change.from, -change.amount);
                add(change.to, change.amount);
                break;
              case "delivered":
                add(change.player, change.ticket.payout);
                break;
              case "built":
                add(change.player, change.grant - change.cost);
                break;
              case "filled":
                add(change.player, change.pay);
                filled.set(
                  change.player,
                  (filled.get(change.player) ?? 0) + change.pay,
                );
                break;
              case "upgraded":
                add(change.player, -change.cost);
                break;
            }
          }
          before = state;
        },
      });
      for (const { id, cash, ledger } of final.players) {
        expect(final.rules.startingCash + (money.get(id) ?? 0)).toBe(cash);
        expect(ledger.deliveries).toBeGreaterThan(0);
        expect(filled.get(id)).toBe(ledger.deliveries);
      }
      for (const kind of [
        "home",
        "starter",
        "loaded",
        "filled",
        "turn",
        "gameOver",
      ])
        expect(seen).toContain(kind);
      expect(seen.has("spike")).toBe(final.spikeBy !== null);
    },
    30_000,
  );

  it("include the Golden Spike with its last round", () => {
    const spikes: GameChange[] = [];
    let before: GameState | null = null;
    const { final } = playGame({
      seed: 1,
      styles: ["roamer", "homebody"],
      onState: (state) => {
        if (before)
          spikes.push(
            ...changesBetween(before, state).filter((c) => c.kind === "spike"),
          );
        before = state;
      },
    });
    expect(final.spikeBy).not.toBeNull();
    expect(spikes).toStrictEqual([
      { kind: "spike", player: final.spikeBy, finalRound: final.finalRound },
    ]);
  });
});
