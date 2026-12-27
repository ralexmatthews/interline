import { describe, expect, it } from "vitest";
import {
  boxAround,
  crowd,
  inSight,
  overlap,
  placeStacks,
  signFor,
  type Rect,
} from "./layout.ts";

const screen = { width: 400, height: 700 };
const stack = (key: string, x: number, y: number) => ({
  key,
  at: { x, y },
  width: 150,
  height: 80,
});
const boxOf = ({ x, y }: { x: number; y: number }): Rect => ({
  x0: x,
  y0: y,
  x1: x + 150,
  y1: y + 80,
});

describe("stacks of buttons", () => {
  it("go to the right of their place when there is room", () => {
    const at = placeStacks([stack("a", 100, 300)], screen, [], 20).get("a");
    expect(at).toEqual({ x: 120, y: 260 });
  });

  it.each([
    [390, 300],
    [5, 5],
    [395, 695],
    [200, -500],
  ])("stay on the screen for a place at %i, %i", (x, y) => {
    const box = boxOf(
      placeStacks([stack("a", x, y)], screen, [], 20).get("a")!,
    );
    expect(box.x0).toBeGreaterThanOrEqual(0);
    expect(box.y0).toBeGreaterThanOrEqual(0);
    expect(box.x1).toBeLessThanOrEqual(400);
    expect(box.y1).toBeLessThanOrEqual(700);
  });

  it("keep off plates and each other", () => {
    const plate = { x0: 200, y0: 200, x1: 400, y1: 400 };
    const placed = placeStacks(
      [stack("a", 180, 300), stack("b", 180, 340)],
      screen,
      [plate],
      20,
    );
    const [a, b] = [boxOf(placed.get("a")!), boxOf(placed.get("b")!)];
    expect(overlap(a, plate)).toBe(0);
    expect(overlap(b, plate)).toBe(0);
    expect(overlap(a, b)).toBe(0);
  });
});

it("a crowd refuses what would overlap", () => {
  const room = crowd([{ x0: 0, y0: 0, x1: 10, y1: 10 }]);
  expect(room.add({ x0: 5, y0: 5, x1: 15, y1: 15 })).toBe(false);
  expect(room.add({ x0: 10, y0: 0, x1: 20, y1: 10 })).toBe(true);
  expect(room.add({ x0: 12, y0: 2, x1: 14, y1: 4 })).toBe(false);
});

it("buttons keep their side until a good part is covered", () => {
  const wide = { width: 800, height: 600 };
  const buttons = { key: "a", at: { x: 400, y: 300 }, width: 150, height: 40 };
  const place = (plate: Rect, sides?: Map<string, number>) =>
    placeStacks([buttons], wide, [plate], 20, sides).get("a")!.x;
  const plate = (x0: number): Rect => ({ x0, y0: 250, x1: 800, y1: 350 });
  const sides = new Map<string, number>();
  expect(place(plate(600), sides)).toBe(420);
  expect(place(plate(550), sides)).toBe(420);
  expect(place(plate(550))).not.toBe(420);
  expect(place(plate(450), sides)).not.toBe(420);
});

describe("a sign for a place out of sight", () => {
  const room = { x0: 0, y0: 0, x1: 800, y1: 400 };
  const plate = { x0: 500, y0: 300, x1: 800, y1: 400 };
  const size = { width: 100, height: 26 };
  const sign = (x: number, y: number, taken: Rect[] = []) =>
    signFor({ x, y }, size, room, [plate, ...taken]);

  it("is needed when a plate covers the place or its tag", () => {
    const wide = { width: 800, height: 400 };
    const seen = (x: number, y: number) =>
      inSight({ x, y }, boxAround({ x, y: y - 26 }, 90, 21), wide, [plate]);
    expect(seen(400, 200)).toBe(true);
    expect(seen(600, 350)).toBe(false);
    expect(seen(460, 350)).toBe(false);
    expect(seen(900, 200)).toBe(false);
  });

  it("goes to the side when the way there is full", () => {
    const route = { x0: 0, y0: 180, x1: 800, y1: 230 };
    const box = sign(1600, 200, [route]);
    expect(overlap(box, route)).toBe(0);
    expect(box.x0).toBeGreaterThan(500);
  });

  it("stays in the room, on the side of the place", () => {
    expect(sign(-900, 200)).toEqual({ x0: 0, y0: 187, x1: 100, y1: 213 });
    expect(sign(400, -500).y0).toBeCloseTo(0);
  });

  it("keeps clear of plates and other signs", () => {
    const first = sign(1600, 800);
    expect(overlap(first, plate)).toBe(0);
    expect(overlap(sign(1600, 800, [first]), first)).toBe(0);
  });
});
