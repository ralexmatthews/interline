import { describe, expect, it } from "vitest";
import { waysBetween, type Action } from "../engine/index.ts";
import { withLeg } from "./plan.ts";
import {
  autoStep,
  newTable,
  pauseBefore,
  play,
  startGo,
  withBot,
  type Table,
} from "./table.ts";

const act = (table: Table, action: Action): Table => {
  const { table: after, notice } = play(table, action);
  expect(notice).toBeNull();
  return after;
};

/** Ann is in Denver with a route to Kansas City, and Bo in Miami. */
function onRoad(): Table {
  const names = ["Ann", "Bo"];
  let table = newTable(
    7,
    names.map((name) => ({ name, bot: null })),
  );
  table = act(table, { type: "chooseStart", player: "p0", city: "Denver" });
  table = act(table, { type: "chooseStart", player: "p1", city: "Miami" });
  const [way] = waysBetween("Denver", "Kansas City");
  return { ...table, plans: [withLeg([], way!.path), []] };
}

describe("steps nobody presses anything for", () => {
  it("are none while it is up to a person", () => {
    const table = onRoad();
    expect(pauseBefore(table)).toBeNull();
    expect(autoStep(table).table).toBe(table);
  });

  it("drive a truck on its way to today's stop, one dot at a time", () => {
    let table = startGo(onRoad());
    const route = table.plans[0]!;
    for (let driven = 1; table.going; driven++) {
      expect(pauseBefore(table)).not.toBeNull();
      table = autoStep(table).table;
      expect(table.game.players[0]!.at).toBe(route[driven - 1]!.spot);
      expect(table.plans[0]).toEqual(route.slice(driven));
    }
    expect(table.game.phase).toMatchObject({ kind: "turn", left: 0 });
    expect(pauseBefore(table)).toBeNull();
  });

  it("are none once the game is over", () => {
    const table = withBot(onRoad(), 0, "allrounder");
    const over: Table = {
      ...table,
      game: { ...table.game, phase: { kind: "gameOver", winners: ["p0"] } },
    };
    expect(pauseBefore(over)).toBeNull();
    expect(autoStep(over).table).toBe(over);
  });
});

describe("a bot standing in for a person", () => {
  it("plays their turns until they are back, and stops their truck", () => {
    const table = withBot(startGo(onRoad()), 0, "allrounder");
    expect(table.going).toBe(false);
    expect(pauseBefore(table)).not.toBeNull();
    const { table: after } = autoStep(table);
    expect(after.game).not.toBe(table.game);

    const back = withBot(after, 0, null);
    expect(pauseBefore(back)).toBeNull();
    expect(autoStep(back).table).toBe(back);
  });

  it("leaves someone else's truck on its way", () => {
    expect(withBot(startGo(onRoad()), 1, "allrounder").going).toBe(true);
  });
});
