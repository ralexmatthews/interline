import { describe, expect, it } from "vitest";
import { boardFor } from "../data/railMap.ts";
import { frame, inSight, readableFrom } from "./frame.ts";
import type { Point } from "./geometry.ts";
import {
  boxAt,
  layoutPins,
  spread,
  type Pin,
  type Placed,
  type Screen,
} from "./layout.ts";

const DESKTOP: Screen = { width: 1280, height: 760 };
const PHONE: Screen = { width: 375, height: 700 };
const FULL_DESKTOP: Screen = { width: 1280, height: 800 };
const FULL_PHONE: Screen = { width: 375, height: 812 };

function overlaps(pins: Pin[], placed: Map<string, Placed>): string[] {
  const boxes = pins
    .filter((pin) => placed.get(pin.key)!.shown)
    .map((pin) => [pin.key, boxAt(pin, placed.get(pin.key)!)] as const);
  return boxes.flatMap(([a, p], i) =>
    boxes
      .slice(i + 1)
      .filter(
        ([, q]) => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1,
      )
      .map(([b]) => `${a} on ${b}`),
  );
}

describe("spread", () => {
  it("leaves angles that are far enough apart", () => {
    expect(spread([0, 1.5, -2], 0.8)).toEqual([0, 1.5, -2]);
  });

  it("pushes close ones apart evenly, in the order given", () => {
    const [a, b] = spread([0.1, 0], 0.8);
    expect(a).toBeCloseTo(0.45);
    expect(b).toBeCloseTo(-0.35);
  });

  it("works across the seam at half a turn", () => {
    const [a, b] = spread([Math.PI - 0.1, -Math.PI + 0.1], 0.8);
    const apart = (b! - a! + 4 * Math.PI) % (2 * Math.PI);
    expect(apart).toBeCloseTo(0.8);
  });

  it("shares the circle when there are too many", () => {
    const turns = spread([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], 0.8);
    const sorted = turns
      .map((t) => (t + 4 * Math.PI) % (2 * Math.PI))
      .toSorted((a, b) => a - b);
    sorted.forEach((turn, i) => {
      const next = sorted[i + 1] ?? sorted[0]! + 2 * Math.PI;
      expect(next - turn).toBeGreaterThan((2 * Math.PI) / 9 - 0.02);
    });
  });
});

/** What the city makes and wants, and three different cargos aboard. */
const CARGO = ["load", "deliver", "dump 1", "dump 2", "dump 3"].map(
  (key): Pin => ({ key, kind: "cargo" }),
);

/** Looks at a city, as at the start of a turn. */
function lookingAt(center: Point, screen: Screen) {
  const pxPerUnit = screen.height / 220;
  return ({ x, y }: Point): Point => ({
    x: screen.width / 2 + (x - center.x) * pxPerUnit,
    y: screen.height / 2 + (y - center.y) * pxPerUnit * 0.75,
  });
}

describe("where tokens go", () => {
  const board = boardFor(6);
  const crowds = [...board.cities.values()].flatMap((city) =>
    [DESKTOP, FULL_DESKTOP, PHONE, FULL_PHONE].map(
      (screen) =>
        [city.id, `${screen.width} x ${screen.height}`, screen] as const,
    ),
  );

  it.each(crowds)("nothing overlaps around %s at %s", (id, _size, screen) => {
    const center = board.cities.get(id)!;
    const far = [...board.tracksAt.get(id)!].map((track) => {
      const { from, to } = board.tracks.get(track)!;
      return board.cities.get(from === id ? to : from)!;
    });
    const near = far[0]!;
    const middle = { x: (center.x + near.x) / 2, y: (center.y + near.y) / 2 };
    const pins: Pin[] = [
      ...far.map((to): Pin => ({ key: `arrow ${to.id}`, kind: "arrow", to })),
      { key: "workshop", kind: "workshop" },
      ...CARGO,
      { key: "build", kind: "build", at: middle },
      { key: "ride", kind: "ride", at: near },
    ];
    const toScreen = lookingAt(center, screen);
    const placed = layoutPins(pins, center, toScreen, screen);
    expect(placed.size).toBe(pins.length);
    expect(overlaps(pins, placed)).toEqual([]);
    for (const pin of pins) {
      // A token stays with its spot when that is off the screen.
      if ("at" in pin && toScreen(pin.at).x > screen.width) continue;
      if ("at" in pin && toScreen(pin.at).x < 0) continue;
      const { x0, x1, y0, y1 } = boxAt(pin, placed.get(pin.key)!);
      expect({ key: pin.key, fits: x0 >= 0 && x1 <= screen.width }).toEqual({
        key: pin.key,
        fits: true,
      });
      expect(y0 >= 0 && y1 <= screen.height).toBe(true);
    }
  });

  it("points at goals only when they are off the screen", () => {
    const chicago = board.cities.get("Chicago")!;
    const pins: Pin[] = [
      { key: "near", kind: "pointer", at: chicago },
      { key: "far", kind: "pointer", at: board.cities.get("Miami")! },
      { key: "farther", kind: "pointer", at: board.cities.get("Tampa")! },
    ];
    for (const screen of [DESKTOP, PHONE]) {
      const toScreen = lookingAt(chicago, screen);
      const placed = layoutPins(pins, null, toScreen, screen);
      expect(placed.get("near")!.shown).toBe(false);
      expect(placed.get("far")!.shown).toBe(true);
      expect(overlaps(pins, placed)).toEqual([]);
      const { x, y } = placed.get("far")!;
      expect(x > 0 && x < screen.width && y > 0 && y < screen.height).toBe(
        true,
      );
    }
  });

  it("lets tokens leave the screen with the train", () => {
    const chicago = board.cities.get("Chicago")!;
    const away = ({ x, y }: Point) => ({ x: x - 4000, y });
    const pins: Pin[] = [{ key: "a", kind: "arrow", to: { x: 0, y: 0 } }];
    expect(layoutPins(pins, chicago, away, DESKTOP).get("a")!.x).toBeLessThan(
      0,
    );
  });
});

describe("tokens and corner plates", () => {
  const center = { x: 500, y: 300 };
  const toScreen = lookingAt(center, PHONE);
  const spotAt = (x: number, y: number): Point => {
    const zero = toScreen({ x: 0, y: 0 });
    const one = toScreen({ x: 1, y: 1 });
    return {
      x: (x - zero.x) / (one.x - zero.x),
      y: (y - zero.y) / (one.y - zero.y),
    };
  };
  const plates = [
    { x0: 12, x1: 215, y0: 12, y1: 100 },
    { x0: 12, x1: 363, y0: 580, y1: 632 },
    { x0: 158, x1: 363, y0: 644, y1: 688 },
  ];
  const clear = (pins: Pin[], train: Point | null, screen = PHONE) => {
    const placed = layoutPins(pins, train, toScreen, screen, plates);
    return pins.filter((pin) => {
      const { x0, x1, y0, y1 } = boxAt(pin, placed.get(pin.key)!);
      return plates.some(
        (p) => x0 < p.x1 && p.x0 < x1 && y0 < p.y1 && p.y0 < y1,
      );
    });
  };

  it("keeps rides and pointers out from under them", () => {
    for (let x = 40; x < 375; x += 30)
      for (let y = 40; y < 700; y += 30)
        expect(
          clear([{ key: "ride", kind: "ride", at: spotAt(x, y) }], center),
        ).toEqual([]);
    for (let turn = 0; turn < 6.28; turn += 0.2) {
      const at = {
        x: center.x + 900 * Math.cos(turn),
        y: center.y + 900 * Math.sin(turn),
      };
      expect(clear([{ key: "p", kind: "pointer", at }], center)).toEqual([]);
    }
  });

  it("finds room for cargo when the train is low on the screen", () => {
    const train = spotAt(187, 470);
    expect(clear(CARGO, train)).toEqual([]);
    const placed = layoutPins(CARGO, train, toScreen, PHONE, plates);
    expect(overlaps(CARGO, placed)).toEqual([]);
  });
});

describe("framing", () => {
  it.each([DESKTOP, PHONE])("keeps every point in view, %o", (screen) => {
    const points = [
      { x: 100, y: 100 },
      { x: 900, y: 550 },
      { x: 300, y: 500 },
    ];
    const { center, distance, project } = frame(points, screen);
    expect(center).toEqual({ x: 500, y: 325 });
    expect(distance).toBeGreaterThan(10);
    for (const point of points) {
      const { x, y } = project(point);
      expect(x > 0 && x < screen.width).toBe(true);
      expect(y > 0 && y < screen.height).toBe(true);
    }
  });

  it("knows when a train is too near the edge to play", () => {
    for (const screen of [PHONE, DESKTOP, { width: 667, height: 375 }]) {
      const { width, height } = screen;
      expect(inSight({ x: width / 2, y: height / 2 }, screen)).toBe(true);
      expect(inSight({ x: width / 2, y: height - 60 }, screen)).toBe(false);
      expect(inSight({ x: width / 2, y: 40 }, screen)).toBe(false);
      expect(inSight({ x: 20, y: height / 2 }, screen)).toBe(false);
      expect(inSight({ x: width + 50, y: height / 2 }, screen)).toBe(false);
    }
  });

  it("keeps the smallest board readable on a phone", () => {
    const cities = [...boardFor(2).cities.values()];
    expect(frame(cities, PHONE).distance).toBeLessThan(200);
    expect(readableFrom(PHONE)).toBeLessThan(130);
  });

  it("does not zoom in too far on one city", () => {
    expect(frame([{ x: 500, y: 300 }], DESKTOP).distance).toBeGreaterThan(20);
  });
});
