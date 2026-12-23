import { describe, expect, it } from "vitest";
import { boardFor, trackBetween, type City } from "../data/railMap.ts";
import {
  boundsOf,
  CAPITAL_SIZE,
  CARGO_ROW_HEIGHT,
  CARGO_ROW_WIDTH,
  CITY_SIZE,
  dotsOf,
  LABEL_HEIGHT,
  labelSpots,
  pickAt,
  type Rect,
  regionNameSpots,
  regionPatch,
  trainSpot,
  trainSpots,
  type Point,
} from "./geometry.ts";

const BOARDS = [2, 3, 4, 5, 6].map((n) => [n, boardFor(n)] as const);
const board = boardFor(2);
const dallas = board.cities.get("Dallas")!;
const houston = board.cities.get("Houston")!;
const dallasHouston = trackBetween(board, "Dallas", "Houston")!;
const RADIUS = 14;

/** From the edge of a city's dot to a name. */
const gapTo = ({ x, y, isCapital }: City, { x0, x1, y0, y1 }: Rect): number =>
  Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)) -
  (isCapital ? CAPITAL_SIZE : CITY_SIZE);

describe("tapping", () => {
  it.each(BOARDS)("finds every city, %i players", (_n, b) => {
    for (const { id, x, y } of b.cities.values())
      expect(pickAt(b, x + 3, y - 3, RADIUS)).toStrictEqual({
        kind: "city",
        city: id,
      });
  });

  it.each(BOARDS)("finds every track at its middle, %i players", (_n, b) => {
    for (const { id, from, to } of b.tracks.values()) {
      const a = b.cities.get(from)!;
      const c = b.cities.get(to)!;
      expect(pickAt(b, (a.x + c.x) / 2, (a.y + c.y) / 2, RADIUS)).toStrictEqual(
        { kind: "track", track: id },
      );
    }
  });

  it("finds nothing on empty ground", () => {
    expect(pickAt(board, -500, -500, RADIUS)).toBeNull();
  });
});

describe("drawing", () => {
  it("puts one dot fewer than the spaces along a track", () => {
    expect(dotsOf(board, dallasHouston)).toStrictEqual([
      { x: (dallas.x + houston.x) / 2, y: (dallas.y + houston.y) / 2 },
    ]);
    for (const track of board.tracks.values())
      expect(dotsOf(board, track)).toHaveLength(track.spaces - 1);
  });

  it("draws a train in its city, or at its dot", () => {
    expect(trainSpot(board, { at: "city", city: "Dallas" })).toMatchObject({
      x: dallas.x,
      y: dallas.y,
    });
    const partway = trainSpot(board, {
      at: "track",
      track: dallasHouston.id,
      to: "Houston",
      left: 1,
    });
    const [dot] = dotsOf(board, dallasHouston);
    expect(partway.x).toBeCloseTo(dot!.x);
    expect(partway.y).toBeCloseTo(dot!.y);
  });

  it.each(BOARDS)("leaves room for cargo under every name, %i", (_n, b) => {
    for (const { x0, x1, y0, y1 } of labelSpots(b).values()) {
      expect(y1 - y0).toBeCloseTo(LABEL_HEIGHT + CARGO_ROW_HEIGHT);
      expect(x1 - x0).toBeGreaterThanOrEqual(CARGO_ROW_WIDTH - 1e-9);
    }
  });

  it.each(BOARDS)("keeps labels off cities and each other, %i", (_n, b) => {
    const labels = [...labelSpots(b).values()];
    expect(labels).toHaveLength(b.cities.size);
    const overlaps = labels.flatMap((a, i) => [
      ...labels
        .slice(i + 1)
        .filter(
          (c) => a.x0 < c.x1 && c.x0 < a.x1 && a.y0 < c.y1 && c.y0 < a.y1,
        ),
      ...[...b.cities.values()].filter(
        ({ x, y }) =>
          x + CITY_SIZE > a.x0 &&
          x - CITY_SIZE < a.x1 &&
          y + CITY_SIZE > a.y0 &&
          y - CITY_SIZE < a.y1,
      ),
    ]);
    expect(overlaps).toStrictEqual([]);
  });

  it.each(BOARDS)("puts every name right next to its city, %i", (_n, b) => {
    const far = [...labelSpots(b)]
      .map(([id, spot]) => [id, gapTo(b.cities.get(id)!, spot)] as const)
      .filter(([, away]) => away < 0 || away > 4);
    expect(far).toStrictEqual([]);
  });

  it.each(BOARDS)("keeps names twice as far from other cities, %i", (_n, b) => {
    const unclear = [...labelSpots(b)].flatMap(([id, spot]) => {
      const own = gapTo(b.cities.get(id)!, spot);
      return [...b.cities.values()]
        .filter((other) => other.id !== id && gapTo(other, spot) <= own * 2)
        .map((other) => `${id} near ${other.id}`);
    });
    expect(unclear).toStrictEqual([]);
  });

  it.each(BOARDS)("aligns names towards their city, %i", (_n, b) => {
    for (const [id, spot] of labelSpots(b)) {
      const city = b.cities.get(id)!;
      const spare = (spot.x1 - spot.x0) * 0.3;
      const shift = { left: 0, center: spare / 2, right: spare }[spot.align];
      const x0 = spot.x0 + shift;
      const narrower = { ...spot, x0, x1: spot.x1 - spare + shift };
      expect(gapTo(city, narrower)).toBeCloseTo(gapTo(city, spot));
    }
  });

  it("stands trains side by side when they meet", () => {
    const at = (city: string) => ({
      trains: [{ position: { at: "city", city } as const }],
    });
    const [[a], [b], [c]] = trainSpots(board, [
      at("Dallas"),
      at("Dallas"),
      at("Houston"),
    ]) as [Point[], Point[], Point[]];
    expect(b!.x - a!.x).toBeGreaterThan(10);
    expect((a!.x + b!.x) / 2).toBeCloseTo(dallas.x);
    expect(c).toEqual({ x: houston.x, y: houston.y });
  });

  it.each(BOARDS)("keeps trains apart when they pass, %i players", (_n, b) => {
    for (const { id, from, to, spaces } of b.tracks.values())
      for (let left = 1; left < spaces; left++) {
        const on = (end: string, rest: number) => ({
          trains: [
            {
              position: {
                at: "track",
                track: id,
                to: end,
                left: rest,
              } as const,
            },
          ],
        });
        const [[p], [q]] = trainSpots(b, [
          on(to, left),
          on(from, spaces - left),
        ]) as [Point[], Point[]];
        expect(Math.hypot(p!.x - q!.x, p!.y - q!.y)).toBeGreaterThan(10);
      }
  });

  it.each(BOARDS)("wraps each region's cities in its patch, %i", (_n, b) => {
    for (const region of b.regions) {
      const cities = b.citiesByRegion
        .get(region)!
        .map((city) => b.cities.get(city)!);
      const patch = regionPatch(cities);
      for (const { x, y } of cities)
        expect(
          patch.every((p, i) => {
            const q = patch[(i + 1) % patch.length]!;
            return (q.x - p.x) * (y - p.y) - (q.y - p.y) * (x - p.x) > 0;
          }),
        ).toBe(true);
    }
  });

  it.each(BOARDS)("keeps region names off cities and labels, %i", (_n, b) => {
    const labels = labelSpots(b);
    const names = regionNameSpots(b, labels);
    expect([...names.keys()]).toStrictEqual([...b.regions]);
    const taken = [
      ...labels.values(),
      ...[...b.cities.values()].map(({ x, y }) => ({
        x0: x - CITY_SIZE,
        x1: x + CITY_SIZE,
        y0: y - CITY_SIZE,
        y1: y + CITY_SIZE,
      })),
    ];
    const hits = [...names].filter(([, a]) =>
      taken.some(
        (c) => a.x0 < c.x1 && c.x0 < a.x1 && a.y0 < c.y1 && c.y0 < a.y1,
      ),
    );
    expect(hits).toStrictEqual([]);
  });

  it.each(BOARDS)("frames every city and its name, %i", (_n, b) => {
    const { x0, y0, x1, y1 } = boundsOf(b);
    for (const name of labelSpots(b).values())
      expect(name.x0 > x0 && name.x1 < x1 && name.y0 > y0 && name.y1 < y1).toBe(
        true,
      );
  });
});
