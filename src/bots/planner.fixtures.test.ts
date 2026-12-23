import { describe, expect, it } from "vitest";
import type { CityId, TrackId } from "../data/railMap.ts";
import {
  boardOf,
  makeTicket,
  newTrain,
  type GameState,
} from "../engine/index.ts";
import { newGame } from "../engine/testUtils.ts";
import fixtures from "./planner.fixtures.json" with { type: "json" };
import { planTrain } from "./planner.ts";
import type { BotStyle } from "./styles.ts";

/*
 * States from bot games, each with the plan the planner gave once it had been
 * checked against the C simulator. Picked so that small changes to its
 * constants show up. `mode` is the route mode that produced the plan.
 */
type Case = (typeof fixtures)[number];

function rebuild(c: Case): GameState {
  const state = newGame(c.players.length);
  const board = boardOf(state);
  let id = 0;
  const ticket = ([from, to]: CityId[]) =>
    makeTicket(state.rules, board, id++, from!, to!);
  state.players.forEach((player, i) => {
    const { home, cash, hasCrew, own } = c.players[i]!;
    Object.assign(player, { home, cash, hasCrew });
    for (const track of own as TrackId[]) state.owners[track] = player.id;
    player.trains = [newTrain(state.rules, home)];
  });
  state.players[c.current]!.trains = c.trains.map((t) => ({
    position: { at: "city", city: t.city },
    speed: t.speed,
    slots: t.slots,
    movesLeft: t.movesLeft,
    tickets: t.tickets.map(ticket),
    cargo: [],
  }));
  const offers = c.offers.map(ticket);
  for (const region of board.regions)
    state.offers[region] = offers.filter(
      ({ from }) => board.cities.get(from)!.region === region,
    );
  state.current = c.current;
  state.round = c.round;
  state.finalRound = c.finalRound;
  state.phase = { kind: "turn", buildsLeft: 1, upgraded: false, taken: {} };
  return state;
}

/** Null when there is no plan. */
function answer(c: Case) {
  const state = rebuild(c);
  const { train, lastTarget, otherTarget } = c;
  const style = c.style as BotStyle;
  const plan = planTrain(state, train, style, lastTarget, otherTarget);
  if (!plan) return null;
  const offer = Object.values(state.offers)
    .flat()
    .find(({ id }) => id === plan.pickup);
  return {
    target: plan.target,
    pickup: offer ? [offer.from, offer.to] : null,
    firstTrack: plan.route.firstTrack,
  };
}

describe("pinned plans", () => {
  it("cover every route mode", () => {
    expect(new Set(fixtures.map((c) => c.mode))).toStrictEqual(
      new Set(["normal", "noBuild", "desperate"]),
    );
  });

  it.each(fixtures.map((c, i) => [i, c.mode, c.style, c] as const))(
    "case %i (%s, %s)",
    (_i, _mode, _style, c) => {
      expect(answer(c)).toStrictEqual(c.expected);
    },
  );
});
