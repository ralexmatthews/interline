import { describe, expect, it } from "vitest";
import {
  lastPart,
  lengthOf,
  settle,
  straighten,
  type Moving,
} from "./motion.ts";

const run = (from: Moving, seconds: number, frame: number): Moving => {
  let now = from;
  for (let i = 0; i < Math.round(seconds / frame); i++)
    now = settle(now, 0.25, frame);
  return now;
};

describe("settling", () => {
  it("comes to rest without passing 0", () => {
    let now: Moving = { at: 100, speed: 0 };
    for (let i = 0; i < 120; i++) {
      const next = settle(now, 0.25, 1 / 60);
      expect(next.at).toBeLessThan(now.at);
      expect(next.at).toBeGreaterThan(0);
      now = next;
    }
    expect(now.at).toBeLessThan(0.01);
  });

  it("is the same at any frame rate", () => {
    const from = { at: 100, speed: 0 };
    expect(run(from, 0.4, 1 / 120).at).toBeCloseTo(run(from, 0.4, 0.05).at, 6);
  });

  it("drives dot after dot at an even speed", () => {
    // A dot of 15 map units every 120 ms.
    let now: Moving = { at: 0, speed: 0 };
    const speeds: number[] = [];
    for (let frame = 0; frame < 60 * 3; frame++) {
      const due = Math.floor((frame / 60) * (1 / 0.12));
      const before = Math.floor(((frame - 1) / 60) * (1 / 0.12));
      if (due > before) now = { ...now, at: now.at + 15 };
      const next = settle(now, 0.25, 1 / 60);
      speeds.push((now.at - next.at) * 60);
      now = next;
    }
    const steady = speeds.slice(60);
    expect(Math.min(...steady)).toBeGreaterThan(125 * 0.8);
    expect(Math.max(...steady)).toBeLessThan(125 * 1.2);
  });
});

describe("a trailer", () => {
  it("swings in behind the truck, from either side", () => {
    expect(straighten(1, 1)).toBeLessThan(0.5);
    expect(straighten(1, 1)).toBeGreaterThan(0);
    expect(straighten(-1, 1)).toBe(-straighten(1, 1));
    expect(straighten(1, 12)).toBeCloseTo(0, 4);
  });

  it("stays bent while the truck stands", () => {
    expect(straighten(1, 0)).toBeCloseTo(1, 10);
  });

  it("is the same at any frame rate", () => {
    let bend = 1;
    for (let i = 0; i < 10; i++) bend = straighten(bend, 0.1);
    expect(bend).toBeCloseTo(straighten(1, 1), 10);
  });
});

describe("the last part of a line", () => {
  const line = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];

  it("starts that far before the end", () => {
    expect(lastPart(line, 15)).toEqual([{ x: 5, y: 0 }, ...line.slice(1)]);
    expect(lastPart(line, 4)).toEqual([{ x: 10, y: 6 }, line[2]]);
  });

  it("is at most the whole line, and at least its end", () => {
    expect(lengthOf(line)).toBe(20);
    expect(lastPart(line, 99)).toEqual(line);
    expect(lastPart(line, 0)).toEqual([line[2]]);
  });
});
