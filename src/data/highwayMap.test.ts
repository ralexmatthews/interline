import { describe, expect, it } from "vitest";
import data from "../../data/highway-map.json" with { type: "json" };
import {
  CITIES,
  cutLine,
  distance,
  distancesFrom,
  fingerprint,
  HIGHWAYS,
  highwayAt,
  isCity,
  mapFingerprint,
  SPOTS,
  spotAt,
  STRETCHES,
} from "./highwayMap.ts";

const kinds = (kind: string) =>
  [...SPOTS.values()].filter((spot) => spot.kind === kind);
const gap = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("the map", () => {
  it("has every city, junction, highway and dot", () => {
    expect(CITIES).toHaveLength(108);
    expect(kinds("city")).toHaveLength(108);
    expect(kinds("junction")).toHaveLength(63);
    expect(HIGHWAYS.size).toBe(57);
    const dots = STRETCHES.reduce((sum, s) => sum + s.lines.length, 0);
    expect(dots).toBe(896);
    expect(kinds("dot")).toHaveLength(dots - STRETCHES.length);
  });

  it("is all connected, with roads that run both ways", () => {
    expect(Math.min(...distancesFrom("Denver"))).toBe(0);
    for (const { id, next } of SPOTS.values())
      for (const other of next) expect(spotAt(other).next).toContain(id);
  });

  it("knows how far apart cities are", () => {
    expect(distance("Los Angeles", "New York")).toBe(58);
    expect(distance("New York", "Los Angeles")).toBe(58);
    expect(distance("Miami", "Key West")).toBe(3);
    expect(distance("Denver", "Denver")).toBe(0);
  });

  it("has the same length on every highway that shares a stretch", () => {
    const seen = new Map<string, number>();
    for (const parts of Object.values(data.highways))
      for (const { from, to, dots } of parts) {
        const ends = [from, to].sort().join("|");
        expect([ends, seen.get(ends) ?? dots]).toEqual([ends, dots]);
        seen.set(ends, dots);
      }
    expect(seen.size).toBe(STRETCHES.length);
  });

  it("counts the other highways each one meets", () => {
    const meets = (id: string) => highwayAt(id).meets.length;
    expect(["US-83", "US-2", "I-79", "I-70", "I-80"].map(meets)).toEqual([
      2, 4, 6, 21, 26,
    ]);
    for (const { id, meets: others } of HIGHWAYS.values()) {
      expect(others).not.toContain(id);
      for (const other of others) expect(highwayAt(other).meets).toContain(id);
    }
  });

  it("has highways in order, without passing a spot twice", () => {
    for (const { id, pieces, dots } of HIGHWAYS.values()) {
      expect(pieces).toHaveLength(["I-59", "US-95"].includes(id) ? 2 : 1);
      const spots = pieces.flat();
      expect([id, new Set(spots).size]).toEqual([id, spots.length]);
      expect(spots.length - pieces.length).toBe(dots);
      for (const piece of pieces)
        for (const [i, spot] of piece.slice(1).entries())
          expect(spotAt(piece[i]!).next).toContain(spot);
      for (const spot of spots) expect(spotAt(spot).highways).toContain(id);
    }
  });

  it("draws each stretch from one end to the other in even steps", () => {
    for (const { spots, lines } of STRETCHES) {
      expect(lines).toHaveLength(spots.length - 1);
      const lengths = lines.map((line, i) => {
        expect(gap(line[0]!, spotAt(spots[i]!))).toBeLessThan(0.2);
        expect(gap(line.at(-1)!, spotAt(spots[i + 1]!))).toBeLessThan(0.2);
        return line.slice(1).reduce((sum, p, k) => sum + gap(line[k]!, p), 0);
      });
      expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(0.1);
    }
  });

  it("tells cities from other spots", () => {
    expect(isCity("Denver")).toBe(true);
    expect(["Shelby", "0.1", "Atlantis", "constructor"].map(isCity)).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect(() => spotAt("Atlantis")).toThrow(RangeError);
    expect(() => highwayAt("I-99")).toThrow(RangeError);
    expect(() => distance("Denver", "Atlantis")).toThrow(RangeError);
  });
});

describe("cutLine", () => {
  it("cuts a bent line into even parts that keep the bend", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 3, y: 0 },
      { x: 3, y: 3 },
    ];
    expect(cutLine(line, 1)).toEqual([line]);
    const [first, second, third] = cutLine(line, 3);
    expect(first).toEqual([line[0], { x: 2, y: 0 }]);
    expect(second).toEqual([{ x: 2, y: 0 }, line[1], { x: 3, y: 1 }]);
    expect(third).toEqual([{ x: 3, y: 1 }, line[2]]);
  });
});

describe("the fingerprint", () => {
  it("changes with the roads, but not with where they are drawn", () => {
    const moved = structuredClone(data);
    moved.cities.Denver.x += 5;
    expect(fingerprint(moved)).toBe(mapFingerprint());
    const longer = structuredClone(data);
    longer.highways["US-83"][0]!.dots++;
    expect(fingerprint(longer)).not.toBe(mapFingerprint());
  });
});
