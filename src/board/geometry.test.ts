import { describe, expect, it } from "vitest";
import { HIGHWAYS, highwayAt, spotAt } from "../data/highwayMap.ts";
import { beside, lineAlong, linesOf, partWay, pickAt } from "./geometry.ts";

describe("picking a place", () => {
  it("finds the place under a tap, and nothing out at sea", () => {
    const { x, y } = spotAt("Denver");
    expect(pickAt({ x, y }, 10)).toBe("Denver");
    expect(pickAt({ x: -200, y: 0 }, 10)).toBeNull();
  });

  it("prefers a city to a dot that is a little nearer", () => {
    const city = spotAt("Denver");
    const dot = spotAt(city.next[0]!);
    const at = (share: number) => ({
      x: city.x + (dot.x - city.x) * share,
      y: city.y + (dot.y - city.y) * share,
    });
    expect(pickAt(at(0.55), 30)).toBe("Denver");
    expect(pickAt(at(0.95), 30)).toBe(dot.id);
  });
});

describe("road lines", () => {
  it("run through every spot, either way", () => {
    const [piece] = highwayAt("I-70").pieces;
    const line = lineAlong(piece!);
    const back = lineAlong(piece!.toReversed());
    expect(back.toReversed()).toEqual(line);
    for (const id of piece!) {
      const { x, y } = spotAt(id);
      const near = line.some((p) => Math.hypot(p.x - x, p.y - y) < 0.01);
      expect([id, near]).toEqual([id, true]);
    }
  });

  it("exist for every piece of every highway", () => {
    for (const { id, pieces } of HIGHWAYS.values())
      expect(linesOf(id)).toHaveLength(pieces.length);
  });

  it("move sideways without changing length much", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 20, y: 0 },
    ];
    expect(beside(line, 3)).toEqual(line.map(({ x }) => ({ x, y: 3 })));
    expect(beside(line, 0)).toEqual(line);
  });
});

it("finds a point part of the way along a line, by its length", () => {
  const line = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 9 },
  ];
  expect(partWay(line, 0)).toEqual({ x: 0, y: 0 });
  expect(partWay(line, 0.5)).toEqual({ x: 1, y: 4 });
  expect(partWay(line, 1)).toEqual({ x: 1, y: 9 });
});
